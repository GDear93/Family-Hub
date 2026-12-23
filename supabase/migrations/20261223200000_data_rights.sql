-- UK GDPR rights: delete a whole household, or your own account. (Data export is done in
-- the app, which can already read everything in its household.)

-- Delete a household and everything in it. Any adult in it may, after typing its name.
-- Its events are NOT deleted from Google Calendar: only the Family Hub copy goes.
create function public.delete_household(p_household uuid, p_confirm_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_adult(p_household) then
    raise exception 'Only an adult in this household can delete it' using errcode = '42501';
  end if;
  if (select h.name from public.households h where h.id = p_household) is distinct from btrim(p_confirm_name) then
    raise exception 'Type the household name exactly to confirm' using errcode = '22023';
  end if;
  -- Behave like the sync process, so deleting events leaves no Google tombstones behind
  -- (and nothing is pushed to Google as a deletion).
  perform set_config('app.google_sync', 'on', true);
  delete from private.google_deletions where household_id = p_household;
  delete from public.households where id = p_household; -- everything else cascades
  perform set_config('app.google_sync', '', true);
end $$;

-- Delete your own login and your member rows. Refused while you're the only adult with a
-- login in a household (delete the household or invite another adult first), and for app
-- admins (who manage sign-up invites).
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  addr text;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from private.app_admins a where a.user_id = uid) then
    raise exception 'The app admin account can''t be deleted from the app' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.members m
    where m.user_id = uid and m.role = 'adult'
      and not exists (
        select 1 from public.members o
        where o.household_id = m.household_id and o.role = 'adult' and o.user_id is not null and o.user_id <> uid)
  ) then
    raise exception 'You''re the only adult with an account in your household. Delete the household first, or invite another adult.' using errcode = '55000';
  end if;
  select u.email into addr from auth.users u where u.id = uid;
  delete from public.members where user_id = uid; -- their events, chores and reminders links go with it
  delete from private.signup_invites where email = lower(addr);
  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_household(uuid, text), public.delete_my_account() from public, anon;
grant execute on function public.delete_household(uuid, text), public.delete_my_account() to authenticated;
