-- Two-way sync with one Google calendar per household (phase 4).
--
-- The google-calendar Edge Function does the syncing. It connects to the database directly and
-- runs `set local app.google_sync = 'on'` so its own writes aren't treated as app edits.
-- App edits mark an event 'dirty' (to push to Google); deleting a linked event leaves a tombstone
-- so the deletion reaches Google. Google's refresh token is stored encrypted (key in Edge
-- Function secrets) in the private schema, which the API can't reach.

alter table public.events
  add column sync_state text not null default 'dirty' check (sync_state in ('dirty', 'synced')),
  add column read_only boolean not null default false,
  add column google_recurring_event_id text,
  add column google_updated_at timestamptz;

create unique index events_google_id_idx on public.events (household_id, google_event_id) where google_event_id is not null;
create index events_dirty_idx on public.events (household_id) where sync_state = 'dirty';

create or replace function private.in_google_sync() returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('app.google_sync', true), '') = 'on'
$$;

-- App inserts can't set sync fields; app edits to synced fields mark the event for pushing;
-- events whose repeat only Google can express can't be edited here (they can be deleted).
create or replace function private.events_before_write() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.in_google_sync() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.google_event_id := null;
    new.google_etag := null;
    new.google_recurring_event_id := null;
    new.google_updated_at := null;
    new.read_only := false;
    new.sync_state := 'dirty';
    return new;
  end if;
  if (new.title, new.notes, new.location, new.all_day, new.starts_at, new.ends_at, new.rrule, new.exdates)
     is distinct from (old.title, old.notes, old.location, old.all_day, old.starts_at, old.ends_at, old.rrule, old.exdates) then
    if old.read_only then
      raise exception 'This event repeats in a way only Google Calendar can change. Edit it there.' using errcode = '42501';
    end if;
    new.sync_state := 'dirty';
  end if;
  return new;
end $$;
create trigger events_before_write before insert or update on public.events
  for each row execute function private.events_before_write();

-- Who's on an event is part of what syncs.
create or replace function private.event_members_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.in_google_sync() then
    update public.events set sync_state = 'dirty' where id = coalesce(new.event_id, old.event_id) and sync_state <> 'dirty' and not read_only;
  end if;
  return null;
end $$;
create trigger event_members_changed after insert or delete on public.event_members
  for each row execute function private.event_members_changed();

create table private.google_deletions (
  household_id uuid not null,
  google_event_id text not null,
  deleted_at timestamptz not null default now(),
  primary key (household_id, google_event_id)
);

create or replace function private.events_after_delete() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.google_event_id is not null and not private.in_google_sync() then
    insert into private.google_deletions (household_id, google_event_id) values (old.household_id, old.google_event_id)
    on conflict do nothing;
    -- Moved occurrences of a deleted series go with it (Google deletes them with the series).
    perform set_config('app.google_sync', 'on', true);
    delete from public.events where household_id = old.household_id and google_recurring_event_id = old.google_event_id;
    perform set_config('app.google_sync', '', true);
  end if;
  return old;
end $$;

-- Sync writes keep updated_at as the time of the last app edit, which conflict handling compares
-- with Google's last change.
create or replace function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.in_google_sync() then
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger events_after_delete after delete on public.events
  for each row execute function private.events_after_delete();

create table private.calendar_links (
  household_id uuid primary key references public.households (id) on delete cascade,
  google_email text,
  calendar_id text,
  calendar_name text,
  refresh_token_enc text not null,
  sync_token text,
  status text not null default 'choose_calendar' check (status in ('choose_calendar', 'connected', 'needs_reconnect', 'error')),
  last_error text,
  last_synced_at timestamptz,
  lock_until timestamptz,
  connected_by uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now()
);

-- One-use values tying Google's sign-in back to the household and adult who started it.
create table private.google_oauth_states (
  state text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Connection status for the Family page (any member).
create or replace function public.google_calendar_status(p_household uuid)
returns table (status text, calendar_name text, google_email text, last_synced_at timestamptz, last_error text)
language sql stable security definer set search_path = '' as $$
  select l.status, l.calendar_name, l.google_email, l.last_synced_at, l.last_error
  from private.calendar_links l
  where l.household_id = p_household and private.is_member(p_household)
$$;

-- Disconnects (adults). Events that came from Google are removed here (they stay in Google and
-- come back on reconnecting); events never synced stay.
create or replace function public.disconnect_google_calendar(p_household uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_adult(p_household) then
    raise exception 'Only adults can disconnect Google Calendar' using errcode = '42501';
  end if;
  perform set_config('app.google_sync', 'on', true);
  delete from public.events where household_id = p_household and google_event_id is not null;
  delete from private.google_deletions where household_id = p_household;
  delete from private.calendar_links where household_id = p_household;
end $$;

revoke all on function public.google_calendar_status(uuid), public.disconnect_google_calendar(uuid) from public, anon;
grant execute on function public.google_calendar_status(uuid), public.disconnect_google_calendar(uuid) to authenticated;
revoke all on function private.in_google_sync() from public;
grant execute on function private.in_google_sync() to authenticated;
