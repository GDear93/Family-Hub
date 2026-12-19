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

## 3b. Supabase sign-in emails (needed for phase 1)
The app signs in with a code typed into the app, so the emails must show the code.
1. Supabase > Authentication > Emails (Templates).
2. In **Magic Link** and in **Confirm signup**, replace the body with:
   `<h2>Your Family Hub code</h2><p>Enter this code in the app: <strong>{{ .Token }}</strong></p><p>It expires in 1 hour.</p>`
3. Subject for both: `Your Family Hub sign-in code`.
4. Authentication > URL Configuration: Site URL `https://family-hub.g-dear.workers.dev`.
Supabase's built-in email sends only a few emails an hour, which is fine for a family.

## 3c. GitHub secrets (needed for database changes)
Repo > Settings > Secrets and variables > Actions:
- `SUPABASE_ACCESS_TOKEN`: Supabase > account avatar > Access Tokens
- `SUPABASE_DB_PASSWORD`: the database password chosen when creating the project
The Database workflow then applies migrations automatically when they reach `main`.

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
