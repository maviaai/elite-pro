-- Additive. Preserve existing rows, including any legacy orphan records.
-- Roll back the app independently. Before a schema rollback export new rows,
-- then remove only the matching constraints, triggers and indexes.
do $$ declare t text;
begin
 foreach t in array array['profiles','watch_items','alerts','journal','ideas','idea_comments','idea_reports','idea_likes'] loop
  if not exists(select 1 from pg_constraint where conrelid=format('public.%I',t)::regclass and conname=t||'_owner_fk') then
   execute format('alter table public.%I add constraint %I foreign key(user_id) references public."user"(id) on delete cascade not valid',t,t||'_owner_fk');
  end if;
  if not exists(select 1 from pg_constraint where conname=t||'_owner_fk' and convalidated) then
   begin
    execute format('alter table public.%I validate constraint %I',t,t||'_owner_fk');
   exception when foreign_key_violation then
    raise warning 'Unmatched historical owner in %',t;
   end;
  end if;
 end loop;
end $$;
create index if not exists alerts_owner_order on alerts(user_id,id desc);
create index if not exists journal_owner_order on journal(user_id,id desc);
create index if not exists watch_owner_order on watch_items(user_id,list_name,rank_index,id);
create index if not exists alerts_delivery on alerts(attempted_at nulls first,id) where email_enabled and emailed_at is null;
create index if not exists ideas_owner on ideas(user_id);
create index if not exists likes_owner on idea_likes(user_id);
create index if not exists comments_owner on idea_comments(user_id);
create index if not exists comments_thread on idea_comments(idea_id,id);
create index if not exists reports_owner on idea_reports(user_id);
create index if not exists reports_thread on idea_reports(idea_id);
create or replace function public.init_desk_profile() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.profiles(user_id) values(new.id) on conflict(user_id) do nothing;
 return new;
end $$;
drop trigger if exists init_desk_profile on "user";
create trigger init_desk_profile after insert on "user" for each row execute function public.init_desk_profile();
insert into public.profiles(user_id) select id from public."user" on conflict(user_id) do nothing;

create table if not exists public.desk_follows (
 follower text not null references public."user"(id) on delete cascade,
 author text not null references public."user"(id) on delete cascade,
 primary key(follower,author),check(follower<>author)
);
create index if not exists follows_author on public.desk_follows(author);
alter table public.desk_follows enable row level security;
revoke all on public.desk_follows from public;
do $$ declare r text;begin
 foreach r in array array['anon','authenticated','service_role'] loop
 if exists(select from pg_roles where rolname=r) then execute format('revoke all on public.desk_follows from %I',r);end if;
 end loop;
end $$;
