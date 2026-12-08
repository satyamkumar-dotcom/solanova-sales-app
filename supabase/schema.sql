-- Paste this whole file in Supabase > SQL Editor > Run (once)
create table profiles(id uuid primary key references auth.users on delete cascade,email text,name text,phone text,role text not null default 'rep' check(role in ('rep','saarthi','manager','admin')),active boolean not null default false,created_at timestamptz default now());
create table records(id text primary key,kind text not null,owner uuid not null references auth.users on delete cascade,data jsonb not null default '{}',deleted boolean not null default false,updated_at timestamptz not null default now());
create index on records(updated_at);
create table settings(id int primary key default 1 check(id=1),cfg jsonb not null default '{}');
insert into settings(id) values(1);
alter table profiles enable row level security;alter table records enable row level security;alter table settings enable row level security;

create function is_admin() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role in ('admin','manager') and active)$$;
create function is_active() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and active)$$;

-- first person to sign up becomes admin; everyone else is a rep waiting for approval
create function new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare f boolean;
begin f:=not exists(select 1 from profiles);
insert into profiles(id,email,name,phone,role,active) values(new.id,new.email,coalesce(new.raw_user_meta_data->>'name',''),coalesce(new.raw_user_meta_data->>'phone',''),case when f then 'admin' else 'rep' end,f);
return new;end$$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

-- is_admin() = admin or manager (can see everything). is_super() = admin only.
create function is_super() returns boolean language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role='admin' and active)$$;

-- rep/saarthi edit own name/phone only. manager can set role/active of non-admins, but never of self and never to admin.
create function guard_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and not is_super() then new.id:=old.id;new.email:=old.email;
if not is_admin() or old.id=auth.uid() or old.role='admin' then new.role:=old.role;new.active:=old.active;
elsif new.role='admin' then raise exception 'Only an admin can make someone admin';end if;end if;return new;end$$;
create trigger g_profile before update on profiles for each row execute function guard_profile();

-- bank details, UPI ID and payee name: only an admin can change them
create or replace function guard_money() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and not is_super() then
new.cfg:=(new.cfg - array['bk','upi','pn']) || coalesce((select jsonb_object_agg(key,value) from jsonb_each(old.cfg) where key in ('bk','upi','pn')),'{}'::jsonb);
end if;return new;end$$;
drop trigger if exists g_money on settings;
create trigger g_money before update on settings for each row execute function guard_money();

create function stamp() returns trigger language plpgsql as $$begin new.updated_at:=now();return new;end$$;
create trigger t_stamp before insert or update on records for each row execute function stamp();

create policy p_sel on profiles for select using(id=auth.uid() or is_admin());
create policy p_upd on profiles for update using(id=auth.uid() or is_super() or (is_admin() and role<>'admin'));
create policy r_sel on records for select using(is_active() and (owner=auth.uid() or is_admin()));
create policy r_ins on records for insert with check(is_active() and (owner=auth.uid() or is_super()));
create policy r_upd on records for update using(is_active() and (owner=auth.uid() or is_super())) with check(is_active() and (owner=auth.uid() or is_super()));
create policy s_sel on settings for select using(is_active());
create policy s_upd on settings for update using(is_admin());
