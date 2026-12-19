# Setup: free accounts and first deploy

Everything here is free. Don't add a payment card anywhere.

## 1. GitHub (done)
Repo: `family-hub` (private).

## 2. Supabase (needed for phase 1)
1. Sign up at supabase.com with GitHub. Choose the **Free** plan.
2. New project: name `family-hub`, region **London (eu-west-2)**, and a strong database password saved in your password manager.
3. Project Settings > API: copy the **Project URL** and **publishable** key (starts sb_publishable_). These go in Cloudflare (step 3) and in `.env.local` for local dev.
4. Free projects pause after 7 days without activity. Daily family use prevents that, and phase 7 adds a keep-alive job.

## 3. Cloudflare Workers (hosting)
The app is deployed as a Cloudflare Worker serving static files (free tier, commercial use allowed).
1. Workers & Pages > Create application > connect the `family-hub` GitHub repo.
2. Build command `npm run build`, deploy command `npx wrangler deploy`, root `/`, branch `main`.
3. `wrangler.jsonc` in the repo serves `dist/` and falls back to index.html so deep links like /calendar work.
4. Variables (Settings > Variables and secrets > Build variables): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
   These are read at build time, so trigger a new build after changing them.
5. The app lives at `https://family-hub.<your-subdomain>.workers.dev`. Every push to `main` redeploys.

## 4. Install on the iPad and iPhones
1. Open the pages.dev address in **Safari**.
2. Share > **Add to Home Screen** > Add.
3. Open it from the Home Screen icon. It should fill the screen with no Safari bars.
4. Wall iPad: Settings > Display & Brightness > Auto-Lock > **Never**. Optionally turn on Settings > Accessibility > Guided Access to lock it to the app.
5. Note the iPad's iPadOS version (Settings > General > About). Aim for 16.4 or later.

## 5. Google Cloud (needed for phase 4 only)
Created later. The OAuth consent screen must be set to **In production**, otherwise refresh tokens expire every 7 days.

## 6. Calendar move (any time before phase 4)
See "Moving from iCloud to Google" in the full plan doc. Remember to tick the Family calendar at calendar.google.com/calendar/syncselect on each account.
