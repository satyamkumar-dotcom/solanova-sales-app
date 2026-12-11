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

-- ===== Discount approvals and project tracking =====
-- A rep/saarthi can only ask (status 'pending'); only admin or manager can approve or reject.
create table if not exists approvals(id text primary key,owner uuid not null references auth.users on delete cascade,sig text not null,info jsonb not null default '{}',status text not null default 'pending' check(status in ('pending','approved','rejected')),decided_by uuid,updated_at timestamptz not null default now());
alter table approvals enable row level security;
create or replace function guard_approval() returns trigger language plpgsql security definer set search_path=public as $$
begin new.updated_at:=now();
if auth.uid() is null then return new;end if;
if tg_op='INSERT' then if not is_admin() then new.status:='pending';new.decided_by:=null;end if;return new;end if;
new.id:=old.id;new.owner:=old.owner;
if is_admin() and old.owner<>auth.uid() then new.sig:=old.sig;new.info:=old.info;new.decided_by:=auth.uid();
elsif not is_admin() then if new.sig=old.sig then new.status:=old.status;new.info:=old.info;new.decided_by:=old.decided_by;else new.status:='pending';new.decided_by:=null;end if;end if;
return new;end$$;
drop trigger if exists g_approval on approvals;
create trigger g_approval before insert or update on approvals for each row execute function guard_approval();
drop policy if exists a_sel on approvals;
create policy a_sel on approvals for select using(is_active() and (owner=auth.uid() or is_admin()));
drop policy if exists a_ins on approvals;
create policy a_ins on approvals for insert with check(is_active() and owner=auth.uid());
drop policy if exists a_upd on approvals;
create policy a_upd on approvals for update using(is_active() and (owner=auth.uid() or is_admin()));

-- manager may also update project records (kind 'projs') of others, nothing else
drop policy if exists r_ins on records;
create policy r_ins on records for insert with check(is_active() and (owner=auth.uid() or is_super() or (is_admin() and kind='projs')));
drop policy if exists r_upd on records;
create policy r_upd on records for update using(is_active() and (owner=auth.uid() or is_super() or (is_admin() and kind='projs'))) with check(is_active() and (owner=auth.uid() or is_super() or (is_admin() and kind='projs')));
create or replace function guard_record() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and not is_super() then new.owner:=old.owner;new.kind:=old.kind;end if;return new;end$$;
drop trigger if exists g_record on records;
create trigger g_record before update on records for each row execute function guard_record();

-- ===== Commission, photos and duplicate check =====
-- commission rows ('comm') can be written by an admin only; photos ('files') by the owner or an admin
drop policy if exists r_ins on records;
create policy r_ins on records for insert with check(is_active() and ((owner=auth.uid() and kind<>'comm') or is_super() or (is_admin() and kind='projs')));
drop policy if exists r_upd on records;
create policy r_upd on records for update using(is_active() and ((owner=auth.uid() and kind<>'comm') or is_super() or (is_admin() and kind='projs'))) with check(is_active() and ((owner=auth.uid() and kind<>'comm') or is_super() or (is_admin() and kind='projs')));

-- lets anyone active check whether a mobile number is already a lead, without seeing other leads
create or replace function find_lead(p text) returns table(name text,owner_name text,created text) language sql security definer stable set search_path=public as $$
select r.data->>'name',(select pr.name from profiles pr where pr.id=r.owner),to_char(to_timestamp(((r.data->>'ts')::numeric)/1000),'DD-MM-YYYY')
from records r where is_active() and r.kind='leads' and not r.deleted and right(regexp_replace(coalesce(r.data->>'phone',''),'\D','','g'),10)=p limit 5$$;

-- ===== Service, stock, profit, customer link, audit log =====
-- who can read/write which kinds of record:
--   cost (profit data): admin only.  comm, stock: admin (stock also manager).  svc: owner, admin, manager.
drop policy if exists r_sel on records;
create policy r_sel on records for select using(is_active() and (owner=auth.uid() or is_admin()) and (kind<>'cost' or is_super()));
drop policy if exists r_ins on records;
create policy r_ins on records for insert with check(is_active() and ((owner=auth.uid() and kind not in ('comm','stock','cost')) or is_super() or (is_admin() and kind in ('projs','svc','stock'))));
drop policy if exists r_upd on records;
create policy r_upd on records for update using(is_active() and ((owner=auth.uid() and kind not in ('comm','stock','cost')) or is_super() or (is_admin() and kind in ('projs','svc','stock')))) with check(is_active() and ((owner=auth.uid() and kind not in ('comm','stock','cost')) or is_super() or (is_admin() and kind in ('projs','svc','stock'))));

-- customer status page: returns progress only, for one secret link code
create index if not exists records_tok on records((data->>'tok')) where kind='projs';
create or replace function public_status(t text) returns jsonb language sql security definer stable set search_path=public as $$
select jsonb_build_object(
 'name',split_part(coalesce(l.data->>'name',''),' ',1),
 'kw',(select q.data->>'kw' from records q where q.kind='quotes' and not q.deleted and q.data->>'lead'=p.data->>'id' order by q.data->>'date' desc limit 1),
 'steps',(select jsonb_object_agg(k,coalesce(p.data->'steps'->k->>'done','')) from unnest(array['adv','mat','ins','net','sub','hand']) k),
 'co',(select cfg->>'co' from settings where id=1),'ph',(select cfg->>'ph' from settings where id=1))
from records p left join records l on l.id='leads:'||(p.data->>'id')
where length(t)>=20 and p.kind='projs' and not p.deleted and p.data->>'tok'=t limit 1$$;
grant execute on function public_status(text) to anon,authenticated;

-- audit log: written only by triggers, read only by admin
create table if not exists audit(id bigserial primary key,at timestamptz not null default now(),who uuid,kind text,ref text,action text,detail text);
alter table audit enable row level security;
drop policy if exists au_sel on audit;
create policy au_sel on audit for select using(is_super());
create index if not exists audit_at on audit(at desc);
create or replace function audit_records() returns trigger language plpgsql security definer set search_path=public as $$
declare a text;d text;
begin if auth.uid() is null then return new;end if;
if tg_op='INSERT' then
  if new.kind in ('pays','quotes','comm','cost','stock') then
    d:=case new.kind when 'pays' then coalesce(new.data->>'name','')||' Rs '||coalesce(new.data->>'amt','')||' '||coalesce(new.data->>'mode','')
      when 'quotes' then coalesce(new.data->>'no','')||' '||coalesce(new.data->>'name','')||' final cost '||coalesce(new.data->>'net','') else left(new.data::text,200) end;
    insert into audit(who,kind,ref,action,detail) values(auth.uid(),new.kind,new.id,'created',d);
  end if;
elsif new.data is distinct from old.data or new.deleted is distinct from old.deleted then
  if new.deleted and not old.deleted then a:='deleted';d:=left(old.data::text,200);
  elsif new.kind='pays' and new.data->>'amt' is distinct from old.data->>'amt' then a:='amount changed';d:=coalesce(old.data->>'name','')||': '||coalesce(old.data->>'amt','')||' -> '||coalesce(new.data->>'amt','');
  elsif new.kind='quotes' and new.data->>'net' is distinct from old.data->>'net' then a:='final cost changed';d:=coalesce(new.data->>'no','')||' '||coalesce(new.data->>'name','')||': '||coalesce(old.data->>'net','')||' -> '||coalesce(new.data->>'net','');
  elsif new.kind='leads' and new.data->>'st' is distinct from old.data->>'st' then a:='stage changed';d:=coalesce(new.data->>'name','')||': '||coalesce(old.data->>'st','')||' -> '||coalesce(new.data->>'st','');
  elsif new.kind in ('comm','cost','stock') then a:='changed';d:=left(new.data::text,200);
  end if;
  if a is not null then insert into audit(who,kind,ref,action,detail) values(auth.uid(),new.kind,new.id,a,d);end if;
end if;
return new;end$$;
drop trigger if exists a_records on records;
create trigger a_records after insert or update on records for each row execute function audit_records();
create or replace function audit_settings() returns trigger language plpgsql security definer set search_path=public as $$
declare k text;
begin if auth.uid() is null then return new;end if;
for k in select n.key from jsonb_each(coalesce(new.cfg,'{}'::jsonb)) n where n.value is distinct from (old.cfg->n.key) loop
  insert into audit(who,kind,ref,action,detail) values(auth.uid(),'settings',k,'changed',left(coalesce(old.cfg->>k,'-'),120)||' -> '||left(coalesce(new.cfg->>k,'-'),120));
end loop;return new;end$$;
drop trigger if exists a_settings on settings;
create trigger a_settings after update on settings for each row execute function audit_settings();
create or replace function audit_profiles() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and (new.role is distinct from old.role or new.active is distinct from old.active) then
  insert into audit(who,kind,ref,action,detail) values(auth.uid(),'profiles',new.id::text,'changed',coalesce(new.name,new.email)||': '||old.role||'/'||old.active||' -> '||new.role||'/'||new.active);
end if;return new;end$$;
drop trigger if exists a_profiles on profiles;
create trigger a_profiles after update on profiles for each row execute function audit_profiles();
create or replace function audit_approvals() returns trigger language plpgsql security definer set search_path=public as $$
begin if auth.uid() is not null and new.status is distinct from old.status then
  insert into audit(who,kind,ref,action,detail) values(auth.uid(),'approvals',new.id,new.status,coalesce(new.info->>'no','')||' '||coalesce(new.info->>'name','')||' discount '||coalesce(new.info->>'cut',''));
end if;return new;end$$;
drop trigger if exists a_approvals on approvals;
create trigger a_approvals after update on approvals for each row execute function audit_approvals();
