create table if not exists profiles (
  user_id text primary key,
  username text,
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_idx on profiles (lower(username)) where username is not null;

create table if not exists watch_items (
  id serial primary key,
  user_id text not null,
  list_name text not null,
  symbol text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists watch_items_uniq on watch_items (user_id, list_name, symbol);

create table if not exists ideas (
  id serial primary key,
  user_id text not null,
  author text not null,
  symbol text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists ideas_created_idx on ideas (created_at desc);

create table if not exists idea_likes (
  idea_id integer not null references ideas (id) on delete cascade,
  user_id text not null,
  primary key (idea_id, user_id)
);

create table if not exists idea_comments (
  id serial primary key,
  idea_id integer not null references ideas (id) on delete cascade,
  user_id text not null,
  author text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists idea_reports (
  id serial primary key,
  idea_id integer not null references ideas (id) on delete cascade,
  user_id text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists alerts (
  id serial primary key,
  user_id text not null,
  symbol text not null,
  target numeric not null,
  direction text not null,
  created_at timestamptz not null default now()
);

create table if not exists journal (
  id serial primary key,
  user_id text not null,
  symbol text not null,
  note text not null,
  created_at timestamptz not null default now()
);
