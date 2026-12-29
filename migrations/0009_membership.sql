alter table profiles add column if not exists membership text not null default 'Free' check(membership in ('Free','Premium','Pro')),
 add column if not exists last_error text, add column if not exists error_at timestamptz;
create table if not exists desk_notice(id integer primary key check(id=1),body text not null);
alter table desk_notice enable row level security;
revoke all on desk_notice from public;
do $$ declare r text; begin
 foreach r in array array['anon','authenticated','service_role'] loop
 if exists(select from pg_roles where rolname=r) then execute format('revoke all on desk_notice from %I',r);end if;
 end loop;
end $$;
create or replace function public.check_alert_count() returns trigger language plpgsql set search_path='' as $$
declare cap integer;
begin
 insert into public.profiles(user_id) values(new.user_id) on conflict do nothing;
 select case membership when 'Pro' then 200 when 'Premium' then 50 else 10 end into cap from public.profiles where user_id=new.user_id for update;
 if (select count(*) from public.alerts where user_id=new.user_id)>=cap then raise exception 'Alert limit reached. Remove an alert first.';end if;
 return new;
end $$;
drop trigger if exists alert_count on alerts;
create trigger alert_count before insert on alerts for each row execute function public.check_alert_count();
