# Family Hub plan (summary)

The full plan, with reasoning and sources: https://claude.ai/artifact/1SSrFmsv5V94tJ4LPK1Wt5

## Decisions
- 2026-12-19: No longer aiming for commercial use: for the family and a few friends' families, free. Sign-up is invite-only, managed by George.
- PWA (no Mac available). A native or App Store build is optional later (phase 8), via Capacitor and a cloud macOS build.
- The shared family calendar moves from iCloud to one shared Google calendar called "Family". iPhones show it natively in Apple Calendar.
- Family-only for now, but multi-household from day one (household_id + RLS) to keep the commercial option open.
- Running cost target: £0 (free tiers only).

## Phases
| # | Phase | Model | Done when |
|---|---|---|---|
| 0 | Setup: scaffold, PWA, conventions, CI | Sonnet | App installs to iPad Home Screen, full screen |
| 1 | Foundations: households/members schema, RLS, magic-link login, app shell | Opus | Two adults on two devices see the same household |
| 2 | Lists and chores (realtime) | Sonnet | Item added on iPhone shows on iPad in under 2s |
| 3 | Calendar (local): views, colours, recurrence, BST | Sonnet; Opus for recurrence/DST | Weekly event correct across the October clock change |
| 4 | Google two-way sync (Edge Function, sync tokens, pg_cron) | Opus | Edit in iPhone Calendar shows on iPad within 10 min, and the reverse |
| 5 | Meals and recipes, ingredients to the shopping list, URL import | Sonnet | Week plan makes a deduplicated shopping list |
| 6 | Display mode: today dashboard, idle screen, night theme, wake lock | Sonnet | iPad runs a week on the wall untouched |
| 7 | Hardening: tests, nightly backup, keep-alive, security review | Sonnet; Opus for the review | Restore rehearsed; no cross-household access |
| 8 | Optional: Capacitor/EventKit, App Store, multi-household onboarding | Opus | Only once 0–7 are in daily use |

## Data model (phase 1+)
households · members · devices · events · calendar_links · lists/list_items · chores/chore_completions · recipes/recipe_ingredients · meal_plan.
Every table has household_id and RLS.

## Status
- [x] Phase 0 scaffold (app shell, PWA manifest and icons, Tailwind, tests, CI, Supabase config)
- [x] Phase 0 deployed: https://family-hub.g-dear.workers.dev (Cloudflare Workers)
- [ ] Phase 0 install on the iPad (waiting for the iPad)
- [x] Phase 1 built on branch `phase-1`: households/members/invites schema + RLS + SQL tests, email + password sign-in, create/join household, Family page
- [x] Phase 1 live (19 Dec 2026): household created, partner invited, Arthur added
- [x] Phase 2 built on branch `phase-2`: lists (Shopping, To-do) and chores with repeats, today-by-person, live updates, Today screen cards
- [x] Phase 2 live (19 Dec 2026)
- [x] Phase 3 built on branch `phase-3`: calendar with day/week/month views, timed and all-day events, repeats (daily, weekly, fortnightly, monthly, yearly), delete one or all repeats, per-person colours, Today card
- [x] Phase 3 live (19 Dec 2026)
- [x] Phase 5 built on branch `phase-5` (before phase 4, which waits for the iCloud import): recipes with website import, servings scaling, weekly meal plan, week's ingredients merged into Shopping, Today meals card
- [x] Phase 5 live (19 Dec 2026), incl. recipe-import Edge Function
- [x] Recipe bank search (branch `recipe-search`): tags/themes, search by name/ingredient/tag/notes, tag filters, one-tap "Add ingredients to Shopping" on any recipe (scaled to chosen servings)
- [x] Recipe bank search live (19 Dec 2026)
- [x] Discover tab (branch `discover`): browse TheMealDB by main ingredient, dish name, category or "Surprise me", save into the recipe bank
- [x] Discover live (19 Dec 2026)
- [x] Open sign-up switched off (19 Dec 2026); only George and his partner had accounts
- [x] Invite-only sign-up built (branch `invite-only`)
- [x] Invite-only sign-up live (19 Dec 2026); verified an uninvited sign-up gets 403
- [x] Nightly backup with restore test and keep-alive (branch `backups`), see docs/restore.md
- [x] Backups live (19 Dec 2026); first run restored all 13 app tables
- [x] Custom lists, weather (Open-Meteo), countdowns, quick delete on list items: live (19 Dec 2026)
- [x] Phone reminders built (branch `reminders`): web push, morning summary, evening chores, per-event reminders
- [ ] Phone reminders tested on George's and his partner's iPhones
- [x] iCloud calendar copied into the family Google calendar (20 Dec 2026)
- [x] Phase 4 Google two-way sync built (branch `google-sync`); waiting on George's Google Cloud setup (client ID/secret in Supabase secrets)
- [ ] Phase 4 live and tested on both iPhones
- [ ] Recipe card import (paste text / photo OCR in the app); George will photograph cards for Claude to transcribe meanwhile
- Before any public release: TheMealDB needs a supporter key (one-off, about £10); the shared test key "1" is for personal use.
- Later option discussed: "Find on BBC Good Food" search shortcut. Bulk-copying recipe sites ruled out (copyright/terms).

## Decisions
- 2026-12-19: No longer aiming for commercial use: for the family and a few friends' families, free. Sign-up is invite-only, managed by George. log
- 2026-12-19: Hosting is a Cloudflare Worker with static assets (Cloudflare's recommended path), not Pages.
- 2026-12-19: Sign-in uses email + password. Emailed codes need editable templates, which free-tier Supabase blocks without custom SMTP; magic links open Safari, not the Home Screen app.
- 2026-12-19: Adults join through one-use, 7-day invite codes; children are members without a login.
- 2026-12-19: Chores repeat via a tested RRULE subset (every day, chosen weekdays, every N days, once) worked out on household-local dates. A chore shared by two people is done once for both.
- 2026-12-19: Supabase projects need explicit table grants for `authenticated`; local SQL tests run without default grants to catch this.
- 2026-12-19: Calendar week view is seven columns of event cards (readable across a kitchen) rather than an hour grid. Editing a repeating event changes the whole series; single occurrences can be deleted.
- 2026-12-19: Phase 5 done before phase 4. Recipe import runs as the `recipe-import` Edge Function (JSON-LD only; sites without it need typing in). Ingredients are stored parsed (quantity/unit/name) and merged for shopping by name and compatible unit.
- 2026-12-19: The calendar import from iCloud waits until just before phase 4 (George's partner owns the iCloud calendar).
- 2026-12-19: Phone reminders use web push from the `notify` Edge Function, called every minute by pg_cron. Nothing is sent twice (a send log is claimed before sending). iPhones only get push from the Home Screen app on iOS 16.4+; delivery can lag a minute or two, so not for anything critical.
- 2026-12-19: Gousto share links point at their weekly menu, not a recipe page, so they can't be imported; use screenshots or photos instead.
- 2026-12-20: Google sync covers one calendar per household ("Family"); personal calendars (full or busy-only) may come later. Every 2 minutes plus a nudge after each edit; newest change wins. Who's on an event rides along in Google's private extended properties. Moved single occurrences become their own events; repeats beyond our rule set (e.g. 2nd Tuesday) are read-only in Family Hub. Disconnecting removes Google-sourced events from Family Hub only. The Google OAuth app is published unverified ("In production") so tokens don't expire after 7 days.
