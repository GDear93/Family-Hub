-- Today screen extras: the household's weather location, and countdowns on events.

alter table public.households
  add column location_name text check (location_name is null or char_length(location_name) between 1 and 120),
  add column latitude double precision check (latitude is null or latitude between -90 and 90),
  add column longitude double precision check (longitude is null or longitude between -180 and 180),
  add constraint households_location_complete check ((latitude is null) = (longitude is null));

grant update (location_name, latitude, longitude) on public.households to authenticated;

alter table public.events add column countdown boolean not null default false;

grant update (countdown) on public.events to authenticated;
