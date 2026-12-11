-- Fly Club: Rimfire (RF) shoots by target number instead of bay.
-- RF shooters are given a target number 1, 2, 3 ... (no A/B letters).
-- All other classes (CF, LG, HG) keep bays 1A to 10B.
-- Run ONCE in Supabase > SQL Editor, after add-classes.sql. Existing data is not changed.

-- 1. Let entries.bay hold either a bay (1A-10B) or a target number (1-99).
do $$
declare fk text;
begin
  select conname into fk
  from pg_constraint
  where conrelid = 'public.entries'::regclass and contype = 'f'
    and conkey = array[(select attnum from pg_attribute
                        where attrelid = 'public.entries'::regclass and attname = 'bay')];
  if fk is not null then
    execute format('alter table public.entries drop constraint %I', fk);
  end if;
end $$;

alter table entries drop constraint if exists entries_bay_format;
alter table entries add constraint entries_bay_format
  check (bay ~ '^([1-9]|10)[AB]$' or bay ~ '^[1-9][0-9]?$');

-- 2. RF must use a target number; CF, LG and HG must use a bay.
create or replace function check_entry_class() returns trigger language plpgsql as $$
declare mt text;
begin
  select match_type into mt from events where id = new.event_id;
  if mt = 'club' and new.shoot_class not in ('RF', 'CF') then
    raise exception 'Club shoots use RF or CF only (got %).', new.shoot_class;
  elsif mt in ('state', 'registered') and new.shoot_class not in ('RF', 'LG', 'HG') then
    raise exception 'State and Registered matches use RF, LG or HG only (got %).', new.shoot_class;
  end if;
  if new.shoot_class = 'RF' and new.bay !~ '^[1-9][0-9]?$' then
    raise exception 'Rimfire (RF) uses a target number such as 1, 2, 3 (got %).', new.bay;
  elsif new.shoot_class <> 'RF' and new.bay !~ '^([1-9]|10)[AB]$' then
    raise exception 'Centrefire classes use a bay such as 1A or 3B (got %).', new.bay;
  end if;
  return new;
end;
$$;
