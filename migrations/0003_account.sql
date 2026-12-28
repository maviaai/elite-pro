alter table profiles add column if not exists timezone text not null default 'UTC';
alter table profiles add column if not exists language text not null default 'en';
alter table profiles add column if not exists theme text;

create table if not exists password_resets (
  id serial primary key,
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_email_idx on password_resets (email, created_at desc);
