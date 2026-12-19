-- Phase 2: shared lists and chores.
--
-- Every table carries household_id. Composite foreign keys (id, household_id) make it
-- impossible to attach a row to a list, chore or member from another household, even by
-- supplying your own household_id. RLS: any member of the household can read and change
-- these (lists and chores are shared family data).

-- Targets for composite foreign keys.
alter table public.members add constraint members_id_household_key unique (id, household_id);

-- ---------------------------------------------------------------------------
-- Lists
-- ---------------------------------------------------------------------------

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null default 'todo' check (kind in ('shopping', 'todo')),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);

create index lists_household_id_idx on public.lists (household_id);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null,
  text text not null check (char_length(btrim(text)) between 1 and 200),
  done boolean not null default false,
  done_at timestamptz,
  assignee_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (list_id, household_id) references public.lists (id, household_id) on delete cascade,
  foreign key (assignee_id, household_id) references public.members (id, household_id) on delete set null (assignee_id)
);

create index list_items_list_id_idx on public.list_items (list_id);
create index list_items_household_id_idx on public.list_items (household_id);

-- ---------------------------------------------------------------------------
-- Chores
-- ---------------------------------------------------------------------------

-- rrule: an iCalendar RRULE (FREQ=DAILY;INTERVAL=2, FREQ=WEEKLY;BYDAY=MO,TH) or 'ONCE'.
-- Occurrences are calendar dates in the household timezone, counted from start_date.
create table public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  rrule text not null default 'FREQ=DAILY' check (char_length(rrule) between 4 and 200),
  start_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);

create index chores_household_id_idx on public.chores (household_id);

create table public.chore_assignees (
  household_id uuid not null references public.households (id) on delete cascade,
  chore_id uuid not null,
  member_id uuid not null,
  primary key (chore_id, member_id),
  foreign key (chore_id, household_id) references public.chores (id, household_id) on delete cascade,
  foreign key (member_id, household_id) references public.members (id, household_id) on delete cascade
);

create index chore_assignees_household_id_idx on public.chore_assignees (household_id);

-- One completion per chore per occurrence date (whoever did it).
create table public.chore_completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  chore_id uuid not null,
  due_date date not null,
  completed_by uuid,
  completed_at timestamptz not null default now(),
  unique (chore_id, due_date),
  foreign key (chore_id, household_id) references public.chores (id, household_id) on delete cascade,
  foreign key (completed_by, household_id) references public.members (id, household_id) on delete set null (completed_by)
);

create index chore_completions_household_date_idx on public.chore_completions (household_id, due_date);

-- ---------------------------------------------------------------------------
-- Row-level security: household members share everything here
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['lists', 'list_items', 'chores', 'chore_assignees', 'chore_completions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "members can read" on public.%I for select to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can add" on public.%I for insert to authenticated with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can change" on public.%I for update to authenticated using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can delete" on public.%I for delete to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Updates limited to the columns people actually edit (ids and household links stay fixed).
grant update (name, kind, sort) on public.lists to authenticated;
grant update (text, done, done_at, assignee_id) on public.list_items to authenticated;
grant update (title, rrule, start_date) on public.chores to authenticated;
-- chore_assignees and chore_completions are added/removed, never edited.

-- ---------------------------------------------------------------------------
-- Live updates: send changes on these tables to subscribed devices (RLS still applies)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.lists, public.list_items, public.chores, public.chore_assignees, public.chore_completions;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Default lists for new and existing households
-- ---------------------------------------------------------------------------

create or replace function public.create_household(p_name text, p_display_name text)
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

  insert into public.lists (household_id, name, kind, sort)
  values (v_household, 'Shopping', 'shopping', 0), (v_household, 'To-do', 'todo', 1);

  return v_household;
end;
$$;

insert into public.lists (household_id, name, kind, sort)
select h.id, l.name, l.kind, l.sort
from public.households h
cross join (values ('Shopping', 'shopping', 0), ('To-do', 'todo', 1)) as l (name, kind, sort)
where not exists (select 1 from public.lists x where x.household_id = h.id);
