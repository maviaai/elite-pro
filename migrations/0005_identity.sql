alter table "user" add column if not exists "twoFactorEnabled" boolean not null default false;
create table if not exists "twoFactor" (
 id text primary key, secret text not null, "backupCodes" text not null,
 "userId" text not null unique references "user"(id) on delete cascade,
 verified boolean default true, "failedVerificationCount" integer default 0, "lockedUntil" timestamptz
);
create table if not exists "rateLimit" (id text primary key, key text unique not null, count integer not null, "lastRequest" bigint not null);
alter table "twoFactor" enable row level security;
alter table "rateLimit" enable row level security;
revoke all on "twoFactor","rateLimit" from public;
do $$ declare r text; begin
 foreach r in array array['anon','authenticated','service_role'] loop
 if exists(select from pg_roles where rolname=r) then execute format('revoke all on "twoFactor","rateLimit" from %I',r); end if;
 end loop;
end $$;
create or replace function public.erase_desk() returns trigger language plpgsql set search_path='' as $$
begin
 delete from public.password_resets where lower(email)=lower(old.email);
 delete from public.idea_comments where user_id=old.id;
 delete from public.idea_reports where user_id=old.id;
 delete from public.idea_likes where user_id=old.id;
 delete from public.ideas where user_id=old.id;
 delete from public.profiles where user_id=old.id;
 delete from public.watch_items where user_id=old.id;
 delete from public.journal where user_id=old.id;
 delete from public.alerts where user_id=old.id;
 return old;
end $$;
drop trigger if exists erase_desk on "user";
create trigger erase_desk after delete on "user" for each row execute function public.erase_desk();
