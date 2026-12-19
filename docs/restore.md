# Backups and restoring

## What's backed up
The **Backup** workflow runs every night at 02:17 UTC (and on demand from GitHub → Actions → Backup → Run workflow). It:
1. Records row counts from the live database.
2. Dumps the live Supabase database: `schema.sql` (tables, policies, functions in `public` and `private`), `data.sql` (all family data) and `auth-data.sql` (accounts, including hashed passwords).
3. Restores the copy into a throwaway local Supabase and checks every table's row count matches. A mismatch fails the run, and GitHub emails the repo owner.
4. Keeps the files as a private workflow artifact for 30 days.

The run also keeps the free Supabase project active, so it never pauses for inactivity.

Backups contain personal family data. They're only visible to people with access to this private GitHub repo: keep two-factor sign-in on that GitHub account.

## Downloading a backup
GitHub → repo → **Actions** → **Backup** → pick a run → **Artifacts** → `family-hub-backup-…` (a zip).

## Restoring
Ask Claude Code to do this with you; the outline is:

**Into the same project** (e.g. data was deleted by mistake):
1. Download the backup from the right date.
2. Restore only what's needed. For a few rows, copy the relevant `COPY` lines from `data.sql`. For everything: empty the app tables, then run `data.sql` with `psql` using the connection string from Supabase → Project Settings → Database, after `set session_replication_role = replica;`.

**Into a new project** (the old one is gone):
1. Create a new free Supabase project (London region).
2. Update `SUPABASE_PROJECT_REF` in the workflows, the GitHub secrets, and the Cloudflare build variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).
3. Let the Database workflow apply the migrations (re-run it from Actions).
4. With `psql` connected to the new project: `set session_replication_role = replica;` then run `auth-data.sql` (accounts, so everyone keeps their password), then `data.sql`.
5. Rebuild the app in Cloudflare and sign in.

## Emergency
- **Lock all sign-ups:** Actions → **Auth lock** → Run workflow.
