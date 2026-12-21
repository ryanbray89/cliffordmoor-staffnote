-- Weekly fire check log for the kennels, cattery, and grooming salon.
-- Safe to run more than once.
-- The app uses the service role key. Row level security is on and there
-- are no public policies, so the anon key cannot read or write.

create table if not exists public.fire_checks (
  id uuid primary key default gen_random_uuid(),
  check_date date not null default ((timezone('Europe/London', now()))::date),
  checked_by text not null check (char_length(btrim(checked_by)) between 1 and 40),
  kennels_cattery_detectors text not null check (kennels_cattery_detectors in ('Pass', 'Fail')),
  grooming_detectors text not null check (grooming_detectors in ('Pass', 'Fail')),
  fire_exits_clear text not null check (fire_exits_clear in ('Pass', 'Fail')),
  extinguishers_ok text not null check (extinguishers_ok in ('Pass', 'Fail')),
  heat_lamp_guards_intact text not null check (heat_lamp_guards_intact in ('Pass', 'Fail')),
  issues_and_actions text not null default '',
  follow_up_status text not null default 'None Needed'
    check (follow_up_status in ('None Needed', 'Open', 'Resolved')),
  sheet_synced_at timestamptz,
  alert_sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint fire_checks_issues_length check (char_length(issues_and_actions) <= 2000)
);

create index if not exists fire_checks_check_date_idx on public.fire_checks (check_date desc, created_at desc);
create index if not exists fire_checks_follow_up_idx on public.fire_checks (follow_up_status);
create index if not exists fire_checks_sheet_synced_idx on public.fire_checks (sheet_synced_at);

alter table public.fire_checks enable row level security;
