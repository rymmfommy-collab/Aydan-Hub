# çábTech

A fast, installable hub for apps, games and links. Each item has its own detail page, official links, comments and questions. Content is managed through the Supabase-backed admin dashboard.

**Live site:** https://x.cabtech.workers.dev

## Project structure

```
Aydan-Hub-main/
├── Aydan Hub/          # Cloudflare static assets
│   ├── index.html      # Public homepage
│   ├── admin.html      # Admin dashboard
│   ├── manifest.json   # Public PWA manifest
│   └── admin-manifest.json
├── src/worker.js       # Dynamic item pages, APIs, sitemap
├── sw.js               # Safe public app-shell caching
├── setup.sql           # Complete Supabase setup / repair script
├── wrangler.jsonc      # Cloudflare Worker + assets config
└── README.md
```

## Deploy

1. Install Node.js and Wrangler: `npm install --save-dev wrangler`.
2. Authenticate: `npx wrangler login`.
3. Deploy from this directory: `npx wrangler deploy`.
4. Confirm the Worker is bound to the `Aydan Hub` assets directory as defined in `wrangler.jsonc`.

## Supabase setup (required)

1. Open the Supabase project used by the website.
2. Open **SQL Editor** and run the complete `setup.sql` script. It creates/repairs the `files`, `comments`, `questions`, and `daily_visits` tables, RPC functions, RLS policies, and the `photos` storage bucket.
3. The configured admin email is `rymmfommy@gmail.com`. If that is not the intended account, change it consistently in `setup.sql`, `Aydan Hub/admin.html`, and `src/worker.js` before deployment.
4. Create or confirm that admin user under **Authentication → Users** and disable public sign-ups.
5. Do not put a Supabase `service_role` or secret key in this repository. The publishable key in the browser is intentionally public; RLS and server-side admin checks provide access control.

## Admin

Open `/admin.html` and sign in with the configured admin account. The dashboard supports item management, photo uploads, comments/replies, Ask Us messages, visit statistics, and IndexNow notifications.

## Caching and offline behaviour

The service worker caches only the public homepage shell and same-origin static assets. It deliberately does not cache `/admin.html`, `/api/*`, `/app/*`, the sitemap, or robots.txt. Item pages and admin data therefore remain live rather than being served from stale offline cache.

## Important

This archive contains the application source and SQL migration. Running the SQL script and deploying the Worker are separate steps; changing these files does not automatically modify the live Cloudflare or Supabase projects.
