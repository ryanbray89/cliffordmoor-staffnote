-- Hide Krystal and Alice from the yard picker, and add Other Staff.
-- Safe to run more than once.
-- Staff rows stay in place so old logs, shopping, walks, and stock keep their names.
-- Do not delete these people: entries.staff_id is ON DELETE SET NULL.

update public.staff
set active = false
where lower(btrim(name)) in ('krystal', 'alice')
  and active = true;

insert into public.staff (id, name, active, sort_order)
select
  '55555555-5555-4555-8555-555555555555',
  'Other Staff',
  true,
  coalesce((select max(sort_order) from public.staff), -1) + 1
where not exists (
  select 1
  from public.staff
  where id = '55555555-5555-4555-8555-555555555555'
     or lower(btrim(name)) = 'other staff'
);

update public.staff
set active = true
where lower(btrim(name)) = 'other staff'
  and active = false;
