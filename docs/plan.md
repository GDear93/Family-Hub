# Family Hub plan (summary)

The full plan, with reasoning and sources: https://claude.ai/artifact/1SSrFmsv5V94tJ4LPK1Wt5

## Decisions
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
- [ ] Phase 0 deploy to Cloudflare Pages and install on the iPad
