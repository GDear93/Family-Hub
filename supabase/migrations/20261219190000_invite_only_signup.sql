-- Invite-only sign-up.
-- * App admins (the owner) keep a list of invited email addresses.
-- * A "before user created" Auth hook refuses any sign-up whose email isn't on the list.
-- The hook is switched on (and open sign-up re-enabled behind it) by the Database workflow.

create table private.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- The owner is the first account ever created (George). No email is stored in the repo.
insert into private.app_admins (user_id)
select id from auth.users order by created_at limit 1
on conflict do nothing;

create table private.signup_invites (
  -- Stored lower-case and trimmed so matching is case-insensitive.
  email text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.app_admins where user_id = (select auth.uid()));
$$;

create function public.list_signup_invites()
returns table (email text, created_at timestamptz, signed_up boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only the app owner can see invites' using errcode = '42501';
  end if;
  return query
    select i.email, i.created_at, exists (select 1 from auth.users u where lower(u.email) = lower(i.email::text))
    from private.signup_invites i
    order by i.created_at desc;
end;
$$;

create function public.invite_signup(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only the app owner can invite people' using errcode = '42501';
  end if;
  insert into private.signup_invites (email, invited_by)
  values (lower(btrim(p_email)), (select auth.uid()))
  on conflict (email) do nothing;
end;
$$;

create function public.revoke_signup_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Only the app owner can remove invites' using errcode = '42501';
  end if;
  delete from private.signup_invites where email = lower(btrim(p_email));
end;
$$;

revoke all on function public.is_app_admin(), public.list_signup_invites(), public.invite_signup(text), public.revoke_signup_invite(text) from public, anon;
grant execute on function public.is_app_admin(), public.list_signup_invites(), public.invite_signup(text), public.revoke_signup_invite(text) to authenticated;

-- The Auth hook: runs as supabase_auth_admin just before a user is created.
create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if v_email <> '' and exists (select 1 from private.signup_invites where email = v_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'This email hasn''t been invited. Ask whoever runs your Family Hub to invite it, then try again.'
  ));
end;
$$;

revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
