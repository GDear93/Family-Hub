# Family Hub — notes for Claude

A family organiser web app (PWA). Shown mainly on a kitchen iPad on the wall, and used and edited on family iPhones.
The full plan is in `docs/plan.md`. Read it at the start of every session and confirm which phase we're on.

## Stack
- React 19 + TypeScript + Vite, Tailwind CSS v4, vite-plugin-pwa, react-router
- Supabase: Postgres, Auth (email + password), Realtime, Edge Functions, pg_cron
- Hosting: Cloudflare Workers static assets via Workers Builds (free tier allows commercial use); config in wrangler.jsonc
- Tests: Vitest + Testing Library (unit), Playwright with iPad and iPhone viewports (e2e), SQL tests for RLS

## Commands
- `npm run dev` runs the app at http://localhost:5173
- `npm test` runs the unit tests
- `npm run test:e2e` runs the Playwright tests (builds and previews first)
- `npm run typecheck` / `npm run lint` / `npm run build`
- `npx supabase start` runs the local backend (needs Docker); `npx supabase db reset` reapplies migrations
- `scripts/test-db.sh <db-url>` runs the SQL RLS tests in `supabase/tests/*.test.sql` (CI does this against a local Supabase)
- `scripts/google-sync-test/run.sh` runs the Google sync end-to-end test (needs Deno and PostgreSQL 16)
- `scripts/test-db-local.sh` runs them without Docker on plain Postgres, in strict mode (no default grants, like the hosted project) and lenient mode (broad default grants, like local Supabase). Both must pass
- Backups: `Backup` workflow nightly (dump, restore test, then ENCRYPTED with the `BACKUP_PASSPHRASE` secret; 30-day artifacts). The repo is public, so never upload or log personal data unencrypted from any workflow. Restore steps in `docs/restore.md`
- Supabase project ref: `dmbboqmtymzgfbppfyug`. Migrations reach production only via the Database workflow on `main`

## Rules that matter
- **Auth:** email + password with "Confirm email" off (free-tier Supabase can't edit email templates without custom SMTP, and magic links open Safari rather than the Home Screen app on iOS). Password reset uses Supabase's default email; the app shows a new-password screen on the PASSWORD_RECOVERY event. Users join a household only via `create_household()` or `accept_invite()`. Sign-up is invite-only: the `hook_before_user_created` Auth hook refuses emails not in `private.signup_invites`, which only app admins (`private.app_admins`, the first account) manage via RPCs. The Database workflow enables the hook, verifies it, then re-opens sign-up; `Auth lock` (manual) closes sign-up completely.
- **Grants:** grant exactly what the app needs, and `revoke update` on a table before granting column-level updates (column grants don't narrow a table-wide grant).
- **Multi-household from day one.** Every table has `household_id`, and row-level security limits users to their own household. Never write a table without RLS policies and an SQL test proving another household can't read it.
- **Secrets stay server-side.** The browser only gets the Supabase URL and publishable key (sb_publishable_…). Google client secrets, refresh tokens and encryption keys live in Supabase secrets and Edge Functions only. Never commit `.env*` files.
- **Time:** store UTC (`timestamptz`) and display in the household timezone (Europe/London by default). Recurrence uses iCalendar RRULE strings. Test anything near the March and October clock changes.
- **UK conventions:** British English, 24-hour clock, DD Month dates, metric units in recipes, week starts Monday.
- **iPad first:** touch targets at least 44px, landscape side rail; iPhone gets the bottom tab bar. The `night:` Tailwind variant gives the dark theme for the wall display.
- **Notifications:** web push via the `notify` Edge Function (`config`, `test`, `run`). pg_cron calls `run` every minute with a cron secret from Vault (`supabase/cron/notify.sql`, applied by the Database workflow, which also creates the VAPID keys once and rotates the cron secret). Scheduling logic lives in `supabase/functions/_shared/reminders.ts`; recurrence, zoned time and event expansion are shared with the app from `_shared/` so both use identical rules. Subscriptions are private to their owner (not even other adults in the household see them).
- **Google Calendar sync:** the `google-calendar` Edge Function syncs each household with one Google calendar (OAuth redirect, `start`/`calendars`/`choose`/`sync`, and `run` from pg_cron every 2 minutes). Push first (tombstones in `private.google_deletions`, then events with `sync_state = 'dirty'`), then pull with Google's sync token; newest change wins. The function writes with `app.google_sync = 'on'` so triggers don't mark its writes dirty. Refresh tokens are AES-GCM encrypted with `GOOGLE_TOKEN_KEY` (created once by the Database workflow; never rotate it). Repeats Google can express but we can't are stored `read_only` (first date only). Mapping in `supabase/functions/_shared/google.ts`; end-to-end test: `DENO=… scripts/google-sync-test/run.sh` (Postgres + fake Google). George's Google Cloud setup guide: https://claude.ai/artifact/MFkCjJZfANb1LhLJqHZxuJ
- **Data rights:** Family → Your data. Export is built in the app from the household tables (`src/lib/exportData.ts`; secrets like invite codes, push keys and Google tokens are left out). `delete_household()` (any adult, typed name) deletes the Family Hub copy only, never Google events; `delete_my_account()` refuses the last adult with a login and the app admin. A new household table must be added to `EXPORT_TABLES`.
- **Free tiers only.** Don't add any service or dependency that needs payment.

## Layout
- `src/features/<area>/`: one folder per feature (today, calendar, lists, chores, meals)
- `src/components/`: shared UI; `src/hooks/`, `src/lib/`: shared logic
- `supabase/migrations/`, `supabase/functions/`, `supabase/tests/`
- `e2e/`: Playwright specs

## How we work
- One branch per phase; small commits per feature; explain the diff before merging.
- Plan first for schema, security, sync and timezone work.
- Run `npm test && npm run typecheck && npm run build` before saying anything is done.
