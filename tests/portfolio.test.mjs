import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import path from 'node:path';
import { markdown,parseArticle,safeWebUrl,validateContent } from '../scripts/lib.mjs';
import { toPost,fromPost,sectionsToHtml,slugify,minutes,toTag,tagList,sortPosts,matches,postPath,arrange } from '../src/content-model.mjs';
test('Markdown escapes markup and prevents script URLs',()=>{
 const rendered=markdown('<script>alert(1)</script>\n\n[bad](javascript:alert)\n\n[good](/about/)',p=>'/Portfolio-'+p);
 assert.ok(!rendered.includes('<script>'));assert.ok(!rendered.includes('href="javascript:'));
 assert.ok(rendered.includes('href="/Portfolio-/about/"'));
 assert.equal(safeWebUrl('javascript:alert(1)'),false);
 assert.equal(safeWebUrl('https://user:password@example.com/'),false);
});
const out=new URL('../dist/',import.meta.url);
async function htmlFiles(dir){const entries=await readdir(dir,{withFileTypes:true});const files=[];for(const entry of entries){const p=path.join(dir,entry.name);if(entry.isDirectory())files.push(...await htmlFiles(p));else if(entry.name.endsWith('.html'))files.push(p);}return files;}
test('every generated page has a title, unique main heading, and canonical metadata',async()=>{
 const files=await htmlFiles(out.pathname);
 const info=JSON.parse(await readFile(new URL('build-info.json',out),'utf8'));
 assert.equal(files.length,info.pages+2); // Plus the noindex admin and 404 pages.
 for(const file of files){const text=await readFile(file,'utf8');
  assert.equal((text.match(/<h1(?:\s|>)/g)||[]).length,1,file);
  assert.ok(/<title>.+?<\/title>/.test(text),file);assert.ok(text.includes('rel="canonical"'),file);
  assert.ok(text.includes('class="skip"'),file);assert.ok(text.includes('<html lang="en">'),file);
  const ids=[...text.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'duplicate IDs: '+file);
  for(const m of text.matchAll(/<img\b([^>]+)>/g))assert.ok(/\balt="/.test(m[1]),'image missing alt: '+file);
 }
});
test('every internal route and asset resolves in the built site',async()=>{
 const fs=await import('node:fs/promises');const info=JSON.parse(await readFile(new URL('build-info.json',out),'utf8'));
 const files=await htmlFiles(out.pathname);
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 const mounts=(config.rewrites||[]).filter(r=>/^https:\/\//.test(r.destination)).map(r=>r.source.replace(/\/:path\*$/,''));
 for(const file of files){const text=await readFile(file,'utf8');
  for(const match of text.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)){
   let pathname=decodeURIComponent(match[1]);
   if(info.basePath){assert.ok(pathname.startsWith(info.basePath+'/'),'link missing base path');pathname=pathname.slice(info.basePath.length);}
   // Runtime apps resolve through Vercel rewrites rather than static files.
   if(mounts.some(m=>pathname===m||pathname.startsWith(m+'/')))continue;
   const target=path.join(out.pathname,pathname.endsWith('/')?pathname+'index.html':pathname);
   await assert.doesNotReject(()=>fs.access(target),`${file}: ${pathname}`);
  }
 }
});
test('draft stories and sample concepts are not published',async()=>{
 await assert.rejects(()=>readFile(new URL('p/designing-pheelm/index.html',out)));
 const home=await readFile(new URL('index.html',out),'utf8');
 assert.ok(home.includes('Leo Battiste'));assert.ok(home.includes('Welcome to my small corner of the internet.'));
 assert.ok(home.includes('Pheelm'));assert.ok(!home.includes('CONCEPT PROJECT'));assert.ok(!home.includes('Designing Pheelm'));
 const project=await readFile(new URL('p/pheelm/index.html',out),'utf8');
 assert.ok(project.includes('https://www.pheelm.com/'));assert.ok(project.includes('naming, logo, brand identity'));
});
test('sitemap includes real pages and excludes drafts',async()=>{
 const sitemap=await readFile(new URL('sitemap.xml',out),'utf8');
 assert.ok(sitemap.includes('/p/pheelm/'));assert.ok(!sitemap.includes('designing-pheelm'));
 assert.ok(sitemap.includes('/p/art-of-simplicity/'));assert.ok(!sitemap.includes('toolbox'));
 for(const page of ['/contact/','/profile/','/terms/'])assert.ok(sitemap.includes(page),page);
 assert.ok(!sitemap.includes('aspect-ratio'),'the Aspect ratio experiment is gone');
 await assert.rejects(()=>readFile(new URL('feed.xml',out)));
});
test('settings page is built, unlisted, and holds the legal links',async()=>{
 const settings=await readFile(new URL('settings/index.html',out),'utf8');
 for(const text of ['Theme','Glass effect','Autoplay videos','Start videos with sound','Data saver','Double-tap to like','Legal','/privacy/','/terms/'])assert.ok(settings.includes(text),text);
 assert.ok(settings.includes('noindex'));assert.ok(settings.includes('aria-label="Back"'));
 const sitemap=await readFile(new URL('sitemap.xml',out),'utf8');assert.ok(!sitemap.includes('/settings/'));
 const profile=await readFile(new URL('profile/index.html',out),'utf8');
 assert.ok(profile.includes('href="/settings/"'));assert.ok(!profile.includes('href="/privacy/"')&&!profile.includes('href="/terms/"'),'legal links moved to Settings');
 const {clean,defaults}=await import('../src/lib/settings.ts').catch(()=>({}));
 if(clean){assert.deepEqual(clean(null),defaults);assert.equal(clean({theme:'blue',glass:'yes',textSize:'large'}).theme,'system');assert.equal(clean({textSize:'large'}).textSize,'large');}
});
test('icons and share image are built and linked',async()=>{
 const home=await readFile(new URL('index.html',out),'utf8');
 assert.ok(home.includes('/assets/favicon.ico')&&home.includes('/assets/favicon.svg')&&home.includes('/assets/apple-touch-icon.png'));
 assert.ok(home.includes('og:image:alt'));
 const og=await readFile(new URL('assets/og.png',out));
 assert.equal(og.readUInt32BE(16),1200);assert.equal(og.readUInt32BE(20),630);
 const ico=await readFile(new URL('assets/favicon.ico',out));assert.equal(ico.readUInt16LE(2),1);
 const settings=await readFile(new URL('settings/index.html',out),'utf8');assert.ok(settings.includes('href="/?tour"'));
});
test('legal pages and post dates are visible',async()=>{
 const privacy=await readFile(new URL('privacy/index.html',out),'utf8');
 const terms=await readFile(new URL('terms/index.html',out),'utf8');
 assert.ok(privacy.includes('like count'));assert.ok(terms.includes('External services'));
 const home=await readFile(new URL('index.html',out),'utf8');
 assert.ok(home.includes('dateTime="2025-09-01"')||home.includes('datetime="2025-09-01"'),'feed cards show their date');
 const article=await readFile(new URL('p/art-of-simplicity/index.html',out),'utf8');
 assert.ok(/datetime="2025-09-01"/i.test(article));assert.ok(article.includes('min read'));
});
test('the shell: a tab bar, a back button on posts, hashtags that open the feed',async()=>{
 const home=await readFile(new URL('index.html',out),'utf8');
 const post=await readFile(new URL('p/pheelm/index.html',out),'utf8');
 for(const html of [home,post]){
  assert.ok(html.includes('aria-label="Main"'),'tab bar');
  for(const href of ['href="/"','href="/contact/"','href="/profile/"'])assert.ok(html.includes(href),href);
  assert.ok(/<a class="tab" href="\/" aria-current="page" aria-label="Feed">/.test(html),'Feed is the current tab');
 }
 assert.ok(!post.includes('class="topbar"')&&!home.includes('class="topbar"'),'no top bar');
 assert.ok(post.includes('href="/?tag=film"'),'hashtags link to the filtered feed');
 assert.ok(home.includes('id="glass-lens"'),'the refraction filter is in the page');
});
test('old addresses redirect to the new ones',async()=>{
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 const to=Object.fromEntries(config.redirects.map(r=>[r.source,r.destination]));
 assert.equal(to['/work/:slug/'],'/p/:slug/');assert.equal(to['/journal/:slug'],'/p/:slug/');
 assert.equal(to['/about/'],'/profile/');assert.equal(to['/dm/'],'/contact/');assert.ok(!to['/contact/']);
 assert.equal(to['/work/'],'/?tag=work');assert.equal(to['/playground/'],'/');
 assert.equal(to['/studio/aspect-ratio/'],'/','the removed experiment sends visitors to the feed');
 assert.equal(to['/studio/'],'/?tag=work');assert.equal(to['/search/'],'/');assert.equal(to['/playground/aspect-ratio/'],'/');
 // Studio items moved to posts; the old experiment address has its own redirect first.
 const item=Object.keys(to).find(k=>k.startsWith('/studio/:slug(')&&k.endsWith('/'));
 assert.equal(to[item],'/p/:slug/');
 const pattern=new RegExp('^/studio/'+item.slice('/studio/:slug'.length).replace(/\/$/,'')+'/?$');
 assert.ok(pattern.test('/studio/pheelm/'));assert.ok(!pattern.test('/studio/aspect-ratio/'));
});
test('content keeps its shape between the database and the site',()=>{
 const row={slug:'x',kind:'work',title:'X',caption:'c',body:'<p>Hi</p>',media:[{src:'a.png',alt:'A',width:1200,height:630}],tags:['film'],details:{role:'r'},pinned:true,featured:true,sort:2,published:true,published_at:'2026-03-04T12:00:00Z'};
 assert.deepEqual(fromPost(toPost(row)),row);
 assert.equal(toPost({...row,kind:'nope'}).kind,'journal');
 assert.equal(sectionsToHtml({sections:[{title:'<b>T</b>',body:'B & C'}],closing:''}),'<h2>&lt;b&gt;T&lt;/b&gt;</h2><p>B &amp; C</p>');
 assert.equal(slugify('Écriture & Type!'),'ecriture-type');assert.equal(minutes('<p>'+'word '.repeat(450)+'</p>'),3);
 assert.equal(toTag('Product Design'),'productdesign');assert.deepEqual(tagList(['#Film','film','UI/UX']),['film','uiux']);
});
test('the feed puts pinned posts first and filters by kind or hashtag',()=>{
 const p=(slug,date,extra={})=>({slug,date,kind:'journal',tags:[],pinned:false,sort:0,details:{},...extra});
 const order=sortPosts([p('old','2025-01-01'),p('new','2026-01-01'),p('pin-b','2024-01-01',{pinned:true,sort:2}),p('pin-a','2023-01-01',{pinned:true,sort:1})]).map(x=>x.slug);
 assert.deepEqual(order,['pin-a','pin-b','new','old']);
 const work=p('w','2026-01-01',{kind:'work',tags:['ios']});
 assert.ok(matches(work,[]));assert.ok(matches(work,['work']));assert.ok(matches(work,['film','ios']));assert.ok(!matches(work,['journal']));
 assert.equal(postPath(work),'/p/w/');assert.equal(postPath(p('a','2026-01-01',{details:{link:'/profile/'}})),'/profile/');
});
test('the admin is built but kept out of search and the sitemap',async()=>{
 const admin=await readFile(new URL('admin/index.html',out),'utf8');assert.ok(admin.includes('noindex'));
 assert.ok(!(await readFile(new URL('sitemap.xml',out),'utf8')).includes('/admin/'));
});
test('the feed menus filter by kind and hashtag together and sort three ways',()=>{
 const p=(slug,date,extra={})=>({slug,date,kind:'photo',tags:[],pinned:false,featured:false,sort:0,details:{},...extra});
 const all=[p('pin','2020-01-01',{pinned:true,kind:'journal'}),p('a','2024-01-01',{tags:['film']}),p('b','2025-01-01',{kind:'work',tags:['film'],featured:true}),p('c','2026-01-01',{kind:'work'})];
 assert.deepEqual(arrange(all).map(x=>x.slug),['pin','c','b','a']);
 assert.deepEqual(arrange(all,{order:'oldest'}).map(x=>x.slug),['pin','a','b','c'],'pinned stays on top');
 assert.deepEqual(arrange(all,{order:'featured'}).map(x=>x.slug),['pin','b','c','a']);
 assert.deepEqual(arrange(all,{kind:'work',tag:'film'}).map(x=>x.slug),['b'],'kind and hashtag both apply');
});
test('the album catalogue has unique entries, the first 100 served from the site, and a listed app',async()=>{
 const {albums,genres}=JSON.parse(await readFile(new URL('../content/album-covers.json',import.meta.url),'utf8'));
 assert.ok(albums.length>=200);assert.equal(new Set(albums.map(a=>a.slug)).size,albums.length,'slugs are unique');assert.equal(new Set(albums.map(a=>a.n)).size,albums.length);
 const ids=new Set(genres.map(g=>g.id));
 for(const a of albums){
  assert.ok(ids.has(a.genre),a.title);assert.match(a.color,/^#[0-9a-f]{6}$/);assert.ok(a.note,a.title);
  if(a.n>100)continue;
  assert.match(a.mbid,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,a.title);
  const n=String(a.n).padStart(3,'0');
  for(const f of [`${n}.webp`,`${n}-s.webp`]) await readFile(new URL(`assets/covers/${f}`,out));
 }
 assert.ok(JSON.parse(await readFile(new URL('assets/covers/found.json',out),'utf8')).files);
 const html=await readFile(new URL('the-art-of-album-covers/index.html',out),'utf8');
 assert.ok(html.includes('The art of album covers'));assert.ok(!html.includes('aria-label="Main"'),'no site tab bar');
 assert.ok((await readFile(new URL('sitemap.xml',out),'utf8')).includes('/the-art-of-album-covers/'));
});


test('post identity belongs only to pinned posts, with hashtags and one action row after the content',async()=>{
 const {JSDOM}=await import('jsdom');
 const {posts}=JSON.parse(await readFile(new URL('../.build/content.json',import.meta.url),'utf8'));
 const home=new JSDOM(await readFile(new URL('index.html',out),'utf8'));
 for(const card of home.window.document.querySelectorAll('.feed .post')){
  const pinned=!!card.querySelector('.post-pin');
  assert.equal(!!card.querySelector('.post-avatar'),pinned,'feed avatar follows pinned state');
  assert.equal(!!card.querySelector('.post-byline > a'),pinned,'feed name follows pinned state');
 }
 home.window.close();
 for(const post of posts.filter(p=>!p.details?.link)){
  const dom=new JSDOM(await readFile(new URL(`p/${post.slug}/index.html`,out),'utf8'));
  const article=dom.window.document.querySelector('article.post-page');
  assert.ok(article,post.slug);
  assert.equal(article.querySelectorAll('.post-lead, .post-caption, .post-excerpt').length,0,post.slug+': descriptions stay on cards');
  if(post.html.trim())assert.equal(article.querySelector('.post-body')?.textContent,JSDOM.fragment(post.html).textContent,post.slug+': full body stays complete');
  assert.equal(!!article.querySelector('.post-avatar'),post.pinned,post.slug+': avatar');
  assert.equal(!!article.querySelector('.post-byline > a'),post.pinned,post.slug+': name');
  const count=post.slug==='welcome'?0:1;
  assert.equal(article.querySelectorAll('.actions').length,count,post.slug+': one bottom action row');
  assert.equal(article.querySelectorAll('.post-actions-end > .actions').length,count,post.slug+': actions are in footer');
  assert.equal(article.querySelectorAll('.post-actions-end .tags a').length,post.tags.length,post.slug+': hashtags are in footer');
  const footer=article.querySelector('.post-actions-end');
  if(footer){
   assert.equal(footer,article.lastElementChild,post.slug+': footer follows all content');
   const body=article.querySelector('.post-body');
   if(body)assert.ok(body.compareDocumentPosition(footer)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING,post.slug+': footer follows body');
   const tags=footer.querySelector('.tags'),actions=footer.querySelector('.actions');
   if(tags&&actions)assert.ok(tags.compareDocumentPosition(actions)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING,post.slug+': actions follow hashtags');
  }
  dom.window.close();
 }
});


test('feed descriptions and body excerpts follow media, or the title on text-only cards',async()=>{
 const {JSDOM}=await import('jsdom');
 const {posts}=JSON.parse(await readFile(new URL('../.build/content.json',import.meta.url),'utf8'));
 const {postPreview}=await import('../src/lib/post-preview.ts');
 const dom=new JSDOM(await readFile(new URL('index.html',out),'utf8'));
 for(const card of dom.window.document.querySelectorAll('.feed .post')){
  const title=card.querySelector('.post-title');
  const post=posts.find(p=>title?.getAttribute('href')===postPath(p));
  if(!post)continue;
  const preview=postPreview(post),description=card.querySelector('.post-caption');
  assert.equal(!!description,!!preview.text,post.slug+': preview presence');
  if(description){
   assert.equal(description.textContent.trim(),preview.text+(preview.excerpt?'…':''),post.slug+': preview text');
   assert.equal(description.classList.contains('post-excerpt'),preview.excerpt,post.slug+': clamp only fallback body text');
   const media=card.querySelector('.media');
   if(media)assert.ok(media.compareDocumentPosition(description)&dom.window.Node.DOCUMENT_POSITION_FOLLOWING,post.slug+': preview follows media');
   else if(title)assert.equal(title.nextElementSibling,description,post.slug+': text-only description immediately follows title');
  }
 }
 dom.window.close();
});

test('No Paywall is a Project that opens its mounted reader',async()=>{
 const post=JSON.parse(await readFile(new URL('../content/posts/no-paywall.json',import.meta.url),'utf8'));
 assert.equal(post.kind,'work');assert.equal(post.published,true);assert.equal(post.details.link,'/no-paywall');
 const home=await readFile(new URL('index.html',out),'utf8');
 assert.ok(home.includes('No Paywall'));assert.ok(home.includes('href="/no-paywall"'));
 await readFile(new URL('assets/no-paywall-cover.png',out));
 const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.ok(config.rewrites.some(r=>r.source==='/no-paywall/:path*'&&r.destination==='https://folio-reader-wine.vercel.app/no-paywall/:path*'));
 assert.ok(config.redirects.some(r=>r.source==='/artivle-paywall-remover/:path*'&&r.destination==='/no-paywall/:path*'));
 const appPath=await readFile(new URL('../apps/no-paywall/lib/routes.ts',import.meta.url),'utf8');assert.ok(appPath.includes("'/no-paywall'"));
});

test('featured sorting treats omitted flags as unfeatured',()=>{
 const posts=[{slug:'new',date:'2026-12-14'},{slug:'featured',date:'2026-11-11',featured:true},{slug:'other',date:'2026-12-13',featured:false}];
 assert.deepEqual(arrange(posts,{order:'featured'}).map(p=>p.slug),['featured','new','other']);
});
