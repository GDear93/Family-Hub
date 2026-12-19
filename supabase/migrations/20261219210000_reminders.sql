-- Phone reminders (web push).
--
-- push_subscriptions: one row per device that turned notifications on. Only the person who
--   owns the row can see or remove it; it's saved through save_push_subscription() so a
--   device that changes hands (e.g. the kitchen iPad) moves cleanly to its new user.
-- notification_settings: each person's choices, shared by all their devices.
-- notification_log: what the notify function has sent, so nothing goes twice. Server only.
-- events.reminder_minutes: "remind me N minutes before" (null = no reminder).

alter table public.events
  add column reminder_minutes integer check (reminder_minutes is null or reminder_minutes in (0, 5, 10, 15, 30, 60, 120, 1440));
grant update (reminder_minutes) on public.events to authenticated;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  device_label text check (device_label is null or char_length(device_label) <= 80),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade
);
create index push_subscriptions_member_idx on public.push_subscriptions (member_id);

create table public.notification_settings (
  member_id uuid primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  morning_time time,          -- null = no morning summary
  evening_time time,          -- null = no evening chore reminder
  event_reminders boolean not null default true,
  updated_at timestamptz not null default now(),
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade
);

create table public.notification_log (
  key text primary key check (char_length(key) <= 300),
  sent_at timestamptz not null default now()
);
create index notification_log_sent_at_idx on public.notification_log (sent_at);

-- Is this member row the signed-in user's own?
create or replace function private.is_own_member(p_member uuid, p_household uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.id = p_member and m.household_id = p_household and m.user_id = (select auth.uid())
  )
$$;
revoke all on function private.is_own_member(uuid, uuid) from public;
grant execute on function private.is_own_member(uuid, uuid) to authenticated;

alter table public.push_subscriptions enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notification_log enable row level security; -- no policies: server only

create policy push_subscriptions_own_select on public.push_subscriptions for select to authenticated
  using (private.is_own_member(member_id, household_id));
create policy push_subscriptions_own_delete on public.push_subscriptions for delete to authenticated
  using (private.is_own_member(member_id, household_id));

create policy notification_settings_own_select on public.notification_settings for select to authenticated
  using (private.is_own_member(member_id, household_id));
create policy notification_settings_own_insert on public.notification_settings for insert to authenticated
  with check (private.is_own_member(member_id, household_id));
create policy notification_settings_own_update on public.notification_settings for update to authenticated
  using (private.is_own_member(member_id, household_id))
  with check (private.is_own_member(member_id, household_id));

revoke all on public.push_subscriptions, public.notification_settings, public.notification_log from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert on public.notification_settings to authenticated;
grant update (morning_time, evening_time, event_reminders, updated_at) on public.notification_settings to authenticated;

-- Save this device's subscription for the signed-in user in `p_household`.
-- Holding the endpoint proves you're on that device, so an existing row for the same
-- endpoint (e.g. someone else used to be signed in on it) is replaced.
create or replace function public.save_push_subscription(p_household uuid, p_endpoint text, p_p256dh text, p_auth text, p_label text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_id uuid;
begin
  select m.id into v_member from public.members m
  where m.household_id = p_household and m.user_id = (select auth.uid());
  if v_member is null then
    raise exception 'Not a member of this household' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (household_id, member_id, endpoint, p256dh, auth, device_label)
  values (p_household, v_member, p_endpoint, p_p256dh, p_auth, nullif(btrim(p_label), ''))
  returning id into v_id;
  insert into public.notification_settings (member_id, household_id, morning_time)
  values (v_member, p_household, '07:30')
  on conflict (member_id) do nothing;
  return v_id;
end $$;
revoke all on function public.save_push_subscription(uuid, text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(uuid, text, text, text, text) to authenticated;
