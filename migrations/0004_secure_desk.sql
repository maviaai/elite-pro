-- The app uses Better Auth and server-side SQL, not Supabase Data API clients.
-- Deny direct access to auth/account and desk tables by the public API roles.
do $$
declare
  t text;
  role_name text;
begin
  foreach t in array array['_migrations','user','session','account','verification','profiles','watch_items','ideas','idea_likes','idea_comments','idea_reports','alerts','journal','password_resets']
  loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('alter table public.%I enable row level security', t);
      foreach role_name in array array['anon','authenticated','service_role']
      loop
        if exists (select 1 from pg_roles where rolname = role_name) then
          execute format('revoke all on table public.%I from %I', t, role_name);
        end if;
      end loop;
      execute format('revoke all on table public.%I from public', t);
    end if;
  end loop;
end $$;

-- Preserve intentionally empty watchlists and prevent duplicate initialization.
alter table profiles add column if not exists watchlist_initialized boolean not null default false;
update profiles set watchlist_initialized = true
where exists (select 1 from watch_items where watch_items.user_id = profiles.user_id);
