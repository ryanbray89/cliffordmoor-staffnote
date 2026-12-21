-- Accident and near-miss book. Rows hold personal health and injury data.
-- Safe to run more than once.
-- The app uses the service role key. Row level security is on and there
-- are no public policies, so the anon key cannot read or write.
-- The first Staff Note entry is ACC-018, continuing the paper / sheet book.

create sequence if not exists public.accidents_ref_seq
  start with 18
  increment by 1;

create table if not exists public.accidents (
  id uuid primary key default gen_random_uuid(),
  ref_number text not null unique
    default ('ACC-' || lpad(nextval('public.accidents_ref_seq')::text, 3, '0')),
  incident_date date not null default ((timezone('Europe/London', now()))::date),
  incident_time text not null
    check (incident_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  incident_type text not null
    check (incident_type in (
      'Animal Bite / Scratch',
      'Accident / Injury',
      'Near-Miss',
      'Slip / Trip / Fall',
      'Other'
    )),
  injured_person text not null check (char_length(btrim(injured_person)) between 1 and 80),
  person_role text not null default 'Staff'
    check (person_role in ('Staff', 'Customer / Visitor', 'Contractor', 'Other')),
  location text not null check (char_length(btrim(location)) between 1 and 80),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  injury_details text not null default '',
  first_aid text not null default '',
  hospital_gp text not null default 'No'
    check (hospital_gp in ('No', 'Yes', 'May Attend')),
  riddor_reportable text not null default 'TBC'
    check (riddor_reportable in ('TBC', 'No', 'Yes')),
  riddor_reported_date text not null default 'N/A',
  corrective_action text not null default '',
  logged_by text not null check (char_length(btrim(logged_by)) between 1 and 40),
  status text not null default 'Follow-up Needed'
    check (status in ('Follow-up Needed', 'Closed')),
  sheet_synced_at timestamptz,
  alert_sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint accidents_injury_length check (char_length(injury_details) <= 2000),
  constraint accidents_first_aid_length check (char_length(first_aid) <= 2000),
  constraint accidents_corrective_length check (char_length(corrective_action) <= 2000),
  constraint accidents_riddor_date check (
    riddor_reported_date = 'N/A'
    or riddor_reported_date ~ '^\d{2}/\d{2}/\d{4}$'
  )
);

create index if not exists accidents_incident_date_idx
  on public.accidents (incident_date desc, created_at desc);
create index if not exists accidents_status_idx on public.accidents (status);
create index if not exists accidents_sheet_synced_idx on public.accidents (sheet_synced_at);

alter table public.accidents enable row level security;

revoke all on table public.accidents from anon, authenticated;
revoke all on sequence public.accidents_ref_seq from anon, authenticated;
grant select, insert, update, delete on table public.accidents to service_role;
grant usage, select on sequence public.accidents_ref_seq to service_role;
