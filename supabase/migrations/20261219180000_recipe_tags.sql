-- Tags/themes on recipes ("Quick", "Veggie", "Batch cook") for searching and filtering.
alter table public.recipes
  add column tags text[] not null default '{}'
  check (cardinality(tags) <= 20 and char_length(array_to_string(tags, ',')) <= 400);

create index recipes_tags_idx on public.recipes using gin (tags);

grant update (tags) on public.recipes to authenticated;
