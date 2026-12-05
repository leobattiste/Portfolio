#!/usr/bin/env python3
"""Resolve the curated archive against MusicBrainz and cache Cover Art Archive covers.

Run from any directory: python scripts/fetch-album-covers.py
Existing successful matches and artwork are reused; --refresh retries all artwork.
MusicBrainz requests are serialized, with at least 1.1 seconds between starts.
No authentication is required. Pillow is used only to normalize non-JPEG artwork;
install it with `python -m pip install Pillow` if such an image is encountered.
The curated title, artist, year, genre, and order are never rewritten from API data.
"""
from __future__ import annotations
import argparse
import concurrent.futures
import io
import json
from pathlib import Path
import re
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / 'content/album-covers.json'
ASSETS = ROOT / 'src/assets'
USER_AGENT = 'LeoBattisteAlbumCoverArchive/1.0 (https://www.leobattiste.com; curated portfolio archive)'
# These are known title/artist aliases, not replacements for the curated display text.
TITLE_ALIASES = {
    9: ['The Beatles', 'The Beatles (The White Album)', 'The Beatles (White Album)'],
    83: ['The Man·Machine', 'Die Mensch·Maschine', 'Die Mensch-Maschine'],
    85: ['✝', '†', 'Cross', 'Cross (†)'],
}
# Verified groups handle title symbols and a common parenthetical alias explicitly.
GROUP_OVERRIDES = {
    4: '5cbd9d7b-597a-3c5e-bfd1-c2b364215560',
    9: '055be730-dcad-31bf-b550-45ba9c202aa3',
    19: 'cb76227e-3ac0-3002-9a10-615a5b73cc59',
    20: 'efea26d1-a016-30f6-b8e2-bc8c02336b0a',
    40: '00d2cd53-21c9-3738-b683-56847b7b0040',
    53: '88861537-d884-370c-800d-7b4a7aed782c',
    61: 'e70bbd60-3144-3d4e-99d1-9e2dba4a39a0',
    70: '3f68cf91-b4f0-39ef-8318-93dc064a53ba',
    83: 'd147e89b-90ca-35b6-9f7b-3e34b8edf63f',
    85: '867d4882-4e8e-3acd-8134-66f19bcca915',
    88: '3d00fb45-f8ab-3436-a8e1-b4bfc4d66913',
    92: '826c9743-a3f0-3479-bf06-8df2e140ef1d',
    93: '63a3ac2f-5d63-3132-98d3-b00385d9a3a2',
    95: '517cbfb2-2279-4af9-8ca7-1c4c1a444925',
}
# Original UK sleeves: the glove/hip photograph and the hinged-lighter design.
ART_RELEASE_OVERRIDES = {
    20: '9920c28f-e1a6-36a5-9fb4-31fde24b2c43',
    93: '1eba9080-0be7-42fb-a331-895d99a1d847',
}
ARTIST_ALIASES = {
    'princeandtherevolution': ['prince', 'princetherevolution'],
    'slyandthefamilystone': ['slythefamilystone'],
    'felakutiandafrica70': ['felaanikulapokutiandafrica70', 'felaandafrica70', 'felaandafrika70', 'felakutiandafrika70', 'felakuti'],
    'bobmarleyandthewailers': ['bobmarleythewailers', 'wailers'],
    'wailers': ['bobmarleythewailers', 'bobmarleyandthewailers'],
    'velvetundergroundnico': ['velvetunderground', 'velvetundergroundandnico'],
    'velvetundergroundandnico': ['velvetundergroundnico', 'velvetunderground'],
}
MB_LOCK = threading.Lock()
MB_LAST_START = 0.0


def normalize(value: str) -> str:
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower()
    value = value.replace('&', ' and ')
    value = re.sub(r'[^a-z0-9]', '', value)
    return value[3:] if value.startswith('the') else value


def request(url: str, *, musicbrainz: bool = False, accept: str = '*/*') -> tuple[bytes, str]:
    global MB_LAST_START
    for attempt in range(4):
        if musicbrainz:
            with MB_LOCK:
                pause = 1.1 - (time.monotonic() - MB_LAST_START)
                if pause > 0:
                    time.sleep(pause)
                MB_LAST_START = time.monotonic()
        try:
            req = urllib.request.Request(url.replace('http://', 'https://', 1), headers={
                'User-Agent': USER_AGENT,
                'Accept': accept,
            })
            with urllib.request.urlopen(req, timeout=35) as response:
                return response.read(), response.url
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 3:
                raise
            time.sleep(max(float(error.headers.get('Retry-After', 0) or 0), 2 ** (attempt + 1)))
        except (urllib.error.URLError, TimeoutError):
            if attempt == 3:
                raise
            time.sleep(2 ** (attempt + 1))
    raise RuntimeError('Request retries exhausted')


def request_json(url: str, *, musicbrainz: bool = False) -> dict:
    return json.loads(request(url, musicbrainz=musicbrainz, accept='application/json')[0])


def artist_matches(album: dict, candidate: dict) -> bool:
    expected = normalize(album['artist'])
    accepted = {expected, *ARTIST_ALIASES.get(expected, [])}
    credits = candidate.get('artist-credit', [])
    joined = ''.join(c.get('name', '') + c.get('joinphrase', '') for c in credits)
    names = {normalize(joined)}
    if len(credits) == 1:
        artist = credits[0].get('artist', {})
        names.add(normalize(artist.get('name', '')))
        names.update(normalize(a.get('name', '')) for a in artist.get('aliases', []))
    return bool(accepted & names)


def title_matches(album: dict, candidate: dict) -> bool:
    titles = [album['title'], *TITLE_ALIASES.get(album['id'], [])]
    # Preserve symbolic album names (e.g. Justice's cross) before ASCII normalization.
    if candidate['title'] in titles:
        return True
    expected = {normalize(t) for t in titles if normalize(t)}
    return normalize(candidate['title']) in expected


def resolve_group(album: dict) -> str:
    known = album.get('musicbrainzId') or GROUP_OVERRIDES.get(album['id'])
    if known:
        # Existing saved matches have already been checked. Explicit overrides are
        # validated on their first run against the same artist/title checks.
        if album.get('musicbrainzId'):
            return known
        candidate = request_json(f'https://musicbrainz.org/ws/2/release-group/{known}?inc=artists&fmt=json', musicbrainz=True)
        if not title_matches(album, candidate) or not artist_matches(album, candidate):
            raise ValueError(f'Known group does not match: {candidate.get("title")} / {candidate.get("artist-credit")}')
        return known
    def quote(value: str) -> str:
        return '"' + value.replace('\\', '\\\\').replace('"', '\\"') + '"'
    query = f'releasegroup:{quote(album["title"])} AND artist:{quote(album["artist"])} AND primarytype:album'
    data = request_json('https://musicbrainz.org/ws/2/release-group/?' + urllib.parse.urlencode({
        'query': query, 'fmt': 'json', 'limit': 20,
    }), musicbrainz=True)
    matches = [g for g in data.get('release-groups', []) if title_matches(album, g) and artist_matches(album, g)]
    if not matches:
        choices = [(g['title'], ''.join(c.get('name', '') + c.get('joinphrase', '') for c in g.get('artist-credit', []))) for g in data.get('release-groups', [])[:6]]
        raise ValueError(f'No exact title/artist match. Candidates: {choices}')
    matches.sort(key=lambda g: (
        bool(g.get('secondary-types')),
        abs(int(g.get('first-release-date', str(album['year']))[:4] or album['year']) - album['year']),
        -int(g.get('score', 0)),
    ))
    return matches[0]['id']


def fetch_art(album: dict, refresh: bool) -> dict:
    target = ASSETS / album['image']
    release_override = ART_RELEASE_OVERRIDES.get(album['id'])
    correct_release = not release_override or album.get('coverArtReleaseUrl', '').endswith(release_override)
    if target.exists() and target.stat().st_size > 1000 and album.get('imageSourceUrl') and correct_release and not refresh:
        return album
    group = album['musicbrainzId']
    archive_path = f'release/{release_override}' if release_override else f'release-group/{group}'
    index = request_json(f'https://coverartarchive.org/{archive_path}')
    fronts = [image for image in index.get('images', []) if image.get('front')]
    if not fronts:
        raise ValueError('Cover Art Archive has no front image for this release group')
    front = next((image for image in fronts if image.get('approved')), fronts[0])
    thumbs = front.get('thumbnails', {})
    image_url = thumbs.get('500') or thumbs.get('large') or f'https://coverartarchive.org/{archive_path}/front-500'
    image_url = image_url.replace('http://', 'https://', 1)
    raw, _ = request(image_url, accept='image/*')
    # Thumbnails are normally JPEG. Preserve them without recompression.
    if not raw.startswith(b'\xff\xd8\xff'):
        try:
            from PIL import Image
        except ImportError as error:
            raise RuntimeError('Non-JPEG cover requires Pillow: python -m pip install Pillow') from error
        with Image.open(io.BytesIO(raw)) as image:
            image.thumbnail((500, 500))
            output = io.BytesIO()
            image.convert('RGB').save(output, format='JPEG', quality=92)
            raw = output.getvalue()
    if len(raw) < 1000:
        raise ValueError('Downloaded artwork is unexpectedly small')
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix('.jpg.part')
    temporary.write_bytes(raw)
    temporary.replace(target)
    album['imageSourceUrl'] = image_url
    album['coverArtReleaseUrl'] = index.get('release')
    return album


def save(data: dict) -> None:
    temporary = MANIFEST.with_suffix('.json.part')
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(MANIFEST)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--refresh', action='store_true', help='Fetch artwork again while preserving verified MusicBrainz matches')
    parser.add_argument('--ids', type=int, nargs='+', help='Process only these archive IDs')
    parser.add_argument('--workers', type=int, default=4, help='Concurrent CAA artwork requests; MusicBrainz always stays sequential')
    args = parser.parse_args()
    data = json.loads(MANIFEST.read_text())
    albums = [a for a in data['albums'] if not args.ids or a['id'] in args.ids]
    failures = []
    completed = 0
    futures = {}
    def collect(future):
        nonlocal completed
        album = futures.pop(future)
        try:
            result = future.result()
            album.update(result)
            completed += 1
            print(f'ART {album["id"]:03d} {album["artist"]} — {album["title"]} ({completed}/{len(albums)})', flush=True)
        except Exception as error:
            failures.append((album['id'], str(error)))
            print(f'ERROR ART {album["id"]:03d}: {error}', flush=True)
        save(data)
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        for album in albums:
            for future in list(futures):
                if future.done():
                    collect(future)
            try:
                album['musicbrainzId'] = resolve_group(album)
                album['sourceUrl'] = f'https://musicbrainz.org/release-group/{album["musicbrainzId"]}'
                save(data)
                print(f'MB {album["id"]:03d} {album["musicbrainzId"]} {album["title"]}', flush=True)
                future = pool.submit(fetch_art, dict(album), args.refresh)
                futures[future] = album
            except Exception as error:
                failures.append((album['id'], str(error)))
                print(f'ERROR MB {album["id"]:03d}: {error}', flush=True)
        for future in concurrent.futures.as_completed(list(futures)):
            collect(future)
    save(data)
    print(f'Finished: {completed}/{len(albums)} covers; {len(failures)} errors.', flush=True)
    for id, error in failures:
        print(f'  {id:03d}: {error}', flush=True)
    return 1 if failures else 0


if __name__ == '__main__':
    raise SystemExit(main())
