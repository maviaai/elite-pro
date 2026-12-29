alter table alerts add column if not exists email_enabled boolean not null default false,
 add column if not exists emailed_at timestamptz, add column if not exists attempted_at timestamptz;
