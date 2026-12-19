-- Phase 3: calendar events.
--
-- Times are stored as UTC instants (timestamptz) and shown in the household timezone.
-- All-day events run from local midnight of the first day to local midnight after the
-- last day (end exclusive), matching Google Calendar.
-- rrule: null (one-off) or an iCalendar RRULE; exdates: occurrence dates (household-local)
-- removed from a repeating event ("delete just this one").
-- google_event_id / google_etag are for the phase 4 sync and unused until then.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (notes is null or char_length(notes) <= 2000),
  location text check (location is null or char_length(location) <= 200),
  all_day boolean not null default false,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  rrule text check (rrule is null or char_length(rrule) between 4 and 200),
  exdates date[] not null default '{}',
  google_event_id text,
  google_etag text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at),
  unique (id, household_id)
);

create index events_household_id_idx on public.events (household_id);
create index events_household_starts_idx on public.events (household_id, starts_at);

create table public.event_members (
  household_id uuid not null references public.households (id) on delete cascade,
  event_id uuid not null,
  member_id uuid not null,
  primary key (event_id, member_id),
  foreign key (event_id, household_id) references public.events (id, household_id) on delete cascade,
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade
);

create index event_members_household_id_idx on public.event_members (household_id);

create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger events_touch_updated_at before update on public.events
  for each row execute function private.touch_updated_at();

do $$
declare
  t text;
begin
  foreach t in array array['events', 'event_members'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "members can read" on public.%I for select to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can add" on public.%I for insert to authenticated with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can change" on public.%I for update to authenticated using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can delete" on public.%I for delete to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant update (title, notes, location, all_day, starts_at, ends_at, rrule, exdates) on public.events to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.events, public.event_members;
  end if;
end $$;
