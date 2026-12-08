-- For an app that is already running: paste in Supabase > SQL Editor > Run.
-- Adds Manager and Saarthi roles and their limits. No data is changed or deleted. Safe to run again.
begin;
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check check(role in ('rep','saarthi','manager','admin'));
create or replace function is_admin() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role in ('admin','manager') and active)$$;
create or replace function is_super() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role='admin' and active)$$;
create or replace function guard_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and not is_super() then new.id:=old.id;new.email:=old.email;
if not is_admin() or old.id=auth.uid() or old.role='admin' then new.role:=old.role;new.active:=old.active;
elsif new.role='admin' then raise exception 'Only an admin can make someone admin';end if;end if;return new;end$$;
drop policy if exists p_upd on profiles;
create policy p_upd on profiles for update using(id=auth.uid() or is_super() or (is_admin() and role<>'admin'));
drop policy if exists r_ins on records;
create policy r_ins on records for insert with check(is_active() and (owner=auth.uid() or is_super()));
drop policy if exists r_upd on records;
create policy r_upd on records for update using(is_active() and (owner=auth.uid() or is_super())) with check(is_active() and (owner=auth.uid() or is_super()));
-- bank details, UPI ID and payee name: only an admin can change them
create or replace function guard_money() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and not is_super() then
new.cfg:=(new.cfg - array['bk','upi','pn']) || coalesce((select jsonb_object_agg(key,value) from jsonb_each(old.cfg) where key in ('bk','upi','pn')),'{}'::jsonb);
end if;return new;end$$;
drop trigger if exists g_money on settings;
create trigger g_money before update on settings for each row execute function guard_money();
commit;
