-- Row-level security and integrity tests for recipes and the meal plan.
\set QUIET on
begin;

\ir helpers.sql

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'adult-a1@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'adult-b1@example.test');

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select public.create_household('Household A', 'George') as hh_a \gset
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select public.create_household('Household B', 'Bob') as hh_b \gset
insert into public.recipes (household_id, title) values (:'hh_b', 'B soup') returning id as recipe_b \gset
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
insert into public.recipes (household_id, title, servings, method, source_url) values (:'hh_a', 'Chilli', 4, 'Brown the mince.', 'https://example.com/chilli') returning id as recipe_a \gset
insert into public.recipe_ingredients (household_id, recipe_id, sort, quantity, unit, name) values (:'hh_a', :'recipe_a', 0, 500, 'g', 'beef mince'), (:'hh_a', :'recipe_a', 1, null, null, 'salt');
select pg_temp.ok((select count(*) from public.recipe_ingredients) = 2, 'member can add a recipe with ingredients');
insert into public.meal_plan (household_id, date, slot, recipe_id) values (:'hh_a', '2026-12-21', 'dinner', :'recipe_a');
insert into public.meal_plan (household_id, date, slot, note) values (:'hh_a', '2026-12-22', 'dinner', 'Pizza night');
select pg_temp.ok((select count(*) from public.meal_plan) = 2, 'member can plan a recipe or a note');
update public.recipes set servings = 6, tags = array['Quick', 'Batch cook'] where id = :'recipe_a';
select pg_temp.ok((select tags from public.recipes where id = :'recipe_a') = array['Quick', 'Batch cook'], 'member can tag a recipe');
select pg_temp.throws(format($q$update public.recipes set tags = array_fill('x'::text, array[21]) where id = %L$q$, :'recipe_a'), 'at most 20 tags');
select pg_temp.ok((select servings from public.recipes where id = :'recipe_a') = 6, 'member can edit a recipe');

select pg_temp.throws(format($q$insert into public.meal_plan (household_id, date) values (%L, '2026-12-23')$q$, :'hh_a'), 'a planned meal needs a recipe or a note');
select pg_temp.throws(format($q$insert into public.meal_plan (household_id, date, slot, note) values (%L, '2026-12-23', 'supper', 'x')$q$, :'hh_a'), 'slot must be breakfast, lunch or dinner');
select pg_temp.throws(format($q$insert into public.meal_plan (household_id, date, recipe_id) values (%L, '2026-12-23', %L)$q$, :'hh_a', :'recipe_b'), 'cannot plan another household''s recipe');
select pg_temp.throws(format($q$insert into public.recipe_ingredients (household_id, recipe_id, name) values (%L, %L, 'x')$q$, :'hh_a', :'recipe_b'), 'cannot add ingredients to another household''s recipe');
select pg_temp.throws(format($q$insert into public.recipes (household_id, title, source_url) values (%L, 'Bad', 'javascript:alert(1)')$q$, :'hh_a'), 'source link must be http(s)');
select pg_temp.throws(format($q$insert into public.recipe_ingredients (household_id, recipe_id, quantity, name) values (%L, %L, -1, 'x')$q$, :'hh_a', :'recipe_a'), 'quantities must be positive');
select pg_temp.throws($q$update public.recipe_ingredients set name = 'x'$q$, 'ingredients are replaced, not edited');
select pg_temp.throws($q$update public.meal_plan set date = '2027-01-01'$q$, 'planned meals are replaced, not edited');
select pg_temp.throws(format($q$update public.recipes set household_id = %L$q$, :'hh_b'), 'recipe household cannot be changed');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) from public.recipes) = 1, 'B1 sees only their own recipe');
select pg_temp.ok((select count(*) from public.recipe_ingredients) = 0, 'B1 cannot see household A ingredients');
select pg_temp.ok((select count(*) from public.meal_plan) = 0, 'B1 cannot see household A meal plan');
update public.recipes set title = 'Hacked';
delete from public.meal_plan;
reset role;
select pg_temp.ok((select title from public.recipes where id = :'recipe_a') = 'Chilli', 'B1 cannot change household A recipes');
select pg_temp.ok((select count(*) from public.meal_plan where household_id = :'hh_a') = 2, 'B1 cannot delete household A meals');

-- Deleting a recipe removes its ingredients and planned meals.
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
delete from public.recipes where id = :'recipe_a';
select pg_temp.ok((select count(*) from public.recipe_ingredients) = 0, 'deleting a recipe removes its ingredients');
select pg_temp.ok((select count(*) from public.meal_plan) = 1, 'deleting a recipe removes it from the plan, notes stay');
reset role;

select pg_temp.login_anon();
select pg_temp.throws('select count(*) from public.recipes', 'anon cannot read recipes');
reset role;

\echo 'All meals RLS tests passed'
rollback;
