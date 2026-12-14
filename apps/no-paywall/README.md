# No Paywall

A public article reader hosted at **https://www.leobattiste.com/no-paywall** and listed in the portfolio's Projects filter. Built with Next.js, Mozilla Readability, JSDOM, DOMPurify, and OpenAlex. It extracts publicly accessible text and offers authorized alternatives for restricted sources; it does not unlock subscriptions.

## Develop and verify

```sh
cd apps/no-paywall
npm ci
npm run dev
```

Open `http://localhost:3000/no-paywall`. No database or API keys are required for the reader.

```sh
npm test
npm run build
npm start
node scripts/check.mjs
node scripts/check-portfolio.mjs
```

The browser check uses Chromium at `/usr/bin/chromium`. Set `BASE_URL=https://www.leobattiste.com` to check the deployed app.

## Hosting

The `folio-reader` Vercel project builds this directory using Node.js 24 and the Next.js preset. The portfolio's root `vercel.json` rewrites `/no-paywall/:path*` to that origin. Its `basePath`, client requests, and fonts share `/no-paywall`; the previous `/artivle-paywall-remover` address redirects here. The portfolio's Vite build and dependencies remain at the repository root.

`content/posts/no-paywall.json` is the portfolio's fallback project entry. The published live entry also exists in the portfolio Supabase `posts` table, as other portfolio projects do. Its `kind: work` places it in Projects, and `details.link` opens the tool directly.

## Reading features and privacy

Light, sepia and dark themes; font controls; browser text-to-speech; bookmarks and recent history stored on-device. Original demo stories are labeled. No account, analytics, advertisements, or server-side article storage. Fonts are local; demo photos are from Unsplash. Browser voice services may process text according to browser settings.

## URL safety

HTTP(S) only; no URL credentials or nonstandard ports. Local hosts and non-public IPs are rejected. Every redirect is revalidated, and direct connections are pinned to validated DNS answers. Responses have time and size limits. Publisher scripts never execute, and extracted HTML is sanitized with a narrow allowlist. The in-memory rate limiter is per instance; a high-traffic public service needs shared rate limiting or Vercel Firewall rules.

For managed cloud development only, `FOLIO_TRUSTED_PROXY=1` uses the inherited `HTTPS_PROXY`. Enable this only with a trusted egress proxy that independently blocks private destinations. Vercel needs no proxy configuration.
