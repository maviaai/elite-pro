alter table profiles add column if not exists paper_book jsonb, add column if not exists paper_version integer not null default 0;
