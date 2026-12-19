-- Phase 5: recipes and the meal plan.
-- Same pattern as lists/chores: household_id everywhere, composite FKs, members share
-- everything, table-wide UPDATE revoked before column grants.

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  servings integer not null default 4 check (servings between 1 and 50),
  method text check (method is null or char_length(method) <= 20000),
  notes text check (notes is null or char_length(notes) <= 2000),
  source_url text check (source_url is null or (char_length(source_url) <= 2000 and source_url ~* '^https?://')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);

create index recipes_household_id_idx on public.recipes (household_id);

create trigger recipes_touch_updated_at before update on public.recipes
  for each row execute function private.touch_updated_at();

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null,
  sort integer not null default 0,
  quantity numeric check (quantity is null or (quantity > 0 and quantity < 100000)),
  unit text check (unit is null or char_length(unit) between 1 and 20),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  foreign key (recipe_id, household_id) references public.recipes (id, household_id) on delete cascade
);

create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id);
create index recipe_ingredients_household_id_idx on public.recipe_ingredients (household_id);

-- A planned meal is a saved recipe or a free-text note ("Pizza night"), or both.
create table public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  date date not null,
  slot text not null default 'dinner' check (slot in ('breakfast', 'lunch', 'dinner')),
  recipe_id uuid,
  note text check (note is null or char_length(btrim(note)) between 1 and 120),
  created_at timestamptz not null default now(),
  check (recipe_id is not null or note is not null),
  foreign key (recipe_id, household_id) references public.recipes (id, household_id) on delete cascade
);

create index meal_plan_household_date_idx on public.meal_plan (household_id, date);

do $$
declare
  t text;
begin
  foreach t in array array['recipes', 'recipe_ingredients', 'meal_plan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$create policy "members can read" on public.%I for select to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can add" on public.%I for insert to authenticated with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can change" on public.%I for update to authenticated using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)))$p$, t);
    execute format($p$create policy "members can delete" on public.%I for delete to authenticated using ((select private.is_member(household_id)))$p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke update, truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant update (title, servings, method, notes, source_url) on public.recipes to authenticated;
-- Ingredients are replaced as a set when a recipe is saved; planned meals are added/removed.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.recipes, public.recipe_ingredients, public.meal_plan;
  end if;
end $$;
