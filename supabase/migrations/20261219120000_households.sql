-- Phase 1: households, members and invites, with row-level security.
--
-- Security model
-- * A user belongs to a household through a `members` row with their user_id.
-- * Users see only households they belong to. Adults manage their household.
-- * Users are linked to a household ONLY through create_household() or accept_invite(),
--   so nobody can attach themselves (or anyone else) to a household they weren't invited to.
-- * Children are members without a login (user_id is null), added by adults.

-- Helpers live in a schema that the Data API doesn't expose.
create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  timezone text not null default 'Europe/London' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now()
);

create type public.member_role as enum ('adult', 'child');

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  colour text not null default '#2563eb' check (colour ~ '^#[0-9a-fA-F]{6}$'),
  role public.member_role not null default 'adult',
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create index members_user_id_idx on public.members (user_id);
create index members_household_id_idx on public.members (household_id);

create table public.household_invites (
  code text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index household_invites_household_id_idx on public.household_invites (household_id);

-- ---------------------------------------------------------------------------
-- Membership helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------

create function private.is_member(hh uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = hh and m.user_id = (select auth.uid())
  );
$$;

create function private.is_adult(hh uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = hh and m.user_id = (select auth.uid()) and m.role = 'adult'
  );
$$;

revoke all on function private.is_member(uuid), private.is_adult(uuid) from public;
grant execute on function private.is_member(uuid), private.is_adult(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.household_invites enable row level security;

-- households: read if you belong; adults can rename / change timezone.
-- No insert policy: households are created through create_household().
create policy "members can read their household"
  on public.households for select to authenticated
  using ((select private.is_member(id)));

create policy "adults can update their household"
  on public.households for update to authenticated
  using ((select private.is_adult(id)))
  with check ((select private.is_adult(id)));

-- members: read everyone in your household; adults add, edit and remove.
create policy "members can read their household's members"
  on public.members for select to authenticated
  using ((select private.is_member(household_id)));

-- Adults may only add members WITHOUT a login (children, or people who will join later).
-- Linking a login to a household happens only through accept_invite().
create policy "adults can add members without a login"
  on public.members for insert to authenticated
  with check ((select private.is_adult(household_id)) and user_id is null);

create policy "adults can update members"
  on public.members for update to authenticated
  using ((select private.is_adult(household_id)))
  with check ((select private.is_adult(household_id)));

create policy "adults can remove members"
  on public.members for delete to authenticated
  using ((select private.is_adult(household_id)));

-- invites: adults can see and revoke their household's invites.
-- No insert policy: invites are created through create_invite().
create policy "adults can read invites"
  on public.household_invites for select to authenticated
  using ((select private.is_adult(household_id)));

create policy "adults can revoke invites"
  on public.household_invites for delete to authenticated
  using ((select private.is_adult(household_id)));

-- Column-level limits on top of RLS: ids, links and timestamps can't be edited directly.
revoke all on public.households, public.members, public.household_invites from anon;
revoke insert, update on public.households from authenticated;
grant update (name, timezone) on public.households to authenticated;
revoke update on public.members from authenticated;
grant update (display_name, colour, role) on public.members to authenticated;
revoke insert, update on public.household_invites from authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Creates a household and makes the caller its first adult.
create function public.create_household(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_household uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  insert into public.households (name) values (btrim(p_name))
  returning id into v_household;

  insert into public.members (household_id, user_id, display_name, role)
  values (v_household, v_uid, btrim(p_display_name), 'adult');

  return v_household;
end;
$$;

-- Creates a one-use, 7-day invite code for another adult. Adults only.
-- 10 characters from a 32-character alphabet (no 0/O/1/I) = 50 random bits.
create function public.create_invite(p_household uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
  v_positions constant int[] := array[0, 1, 2, 3, 4, 9, 10, 11, 12, 13]; -- fully random bytes of a v4 uuid
  i int;
begin
  if v_uid is null or not private.is_adult(p_household) then
    raise exception 'Only adults in this household can invite people' using errcode = '42501';
  end if;

  loop
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    foreach i in array v_positions loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.household_invites where code = v_code);
  end loop;

  insert into public.household_invites (code, household_id, created_by)
  values (v_code, p_household, v_uid);

  return v_code;
end;
$$;

-- Joins the caller to a household with a valid, unused, unexpired invite code.
create function public.accept_invite(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.household_invites;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into v_invite
  from public.household_invites
  where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))
    and used_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'That code is invalid, used or expired' using errcode = 'P0002';
  end if;

  insert into public.members (household_id, user_id, display_name, role)
  values (v_invite.household_id, v_uid, btrim(p_display_name), 'adult')
  on conflict (household_id, user_id) do nothing;

  update public.household_invites
  set used_at = now(), used_by = v_uid
  where code = v_invite.code;

  return v_invite.household_id;
end;
$$;

revoke all on function public.create_household(text, text), public.create_invite(uuid), public.accept_invite(text, text) from public, anon;
grant execute on function public.create_household(text, text), public.create_invite(uuid), public.accept_invite(text, text) to authenticated;
