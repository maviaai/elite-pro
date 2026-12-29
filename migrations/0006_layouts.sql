alter table profiles add column if not exists layouts jsonb not null default '{}'::jsonb;
