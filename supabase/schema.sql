-- Solanova Field Sales: Supabase schema
-- Supabase Dashboard > SQL Editor me poora paste karke Run karein.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  phone text not null default '',
  email text not null default '',
  role text not null default 'rep' check (role in ('rep','admin')),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin' and active)
$$;

create or replace function public.is_active_user() returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and active)
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name',''), coalesce(new.raw_user_meta_data->>'phone',''), coalesce(new.email,''));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create table if not exists public.leads (
  id uuid primary key,
  owner uuid not null default auth.uid() references public.profiles(id),
  name text not null,
  phone text not null default '',
  city text not null default '',
  seg text not null default 'home' check (seg in ('home','biz')),
  addr text not null default '',
  email text not null default '',
  bill numeric not null default 0,
  st text not null default 'New' check (st in ('New','Surveyed','Quoted','Negotiation','Won','Lost')),
  fu date,
  roof text not null default '',
  load text not null default '',
  phase text not null default 'Single',
  shadow text not null default 'None',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key,
  lead_id uuid references public.leads(id) on delete set null,
  owner uuid not null default auth.uid() references public.profiles(id),
  no text not null default '',
  name text not null default '',
  phone text not null default '',
  kw numeric not null default 0,
  sys text not null default 'On-Grid',
  seg text not null default 'home',
  gross numeric not null default 0,
  net numeric not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key,
  lead_id uuid references public.leads(id) on delete set null,
  owner uuid not null default auth.uid() references public.profiles(id),
  name text not null default '',
  amt numeric not null default 0,
  mode text not null default 'UPI',
  pdate date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,
  bom jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.app_settings(id) values (1) on conflict do nothing;

create index if not exists leads_owner_idx on public.leads(owner);
create index if not exists quotes_owner_idx on public.quotes(owner);
create index if not exists quotes_lead_idx on public.quotes(lead_id);
create index if not exists payments_owner_idx on public.payments(owner);
create index if not exists payments_lead_idx on public.payments(lead_id);

do $$ declare t text; begin
  foreach t in array array['leads','quotes','payments','app_settings'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.quotes enable row level security;
alter table public.payments enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select using (id = auth.uid());
drop policy if exists profiles_admin on public.profiles;
create policy profiles_admin on public.profiles for all using (public.is_admin()) with check (public.is_admin());

do $$ declare t text; begin
  foreach t in array array['leads','quotes','payments'] loop
    execute format('drop policy if exists %I on public.%I', t||'_rep', t);
    execute format('create policy %I on public.%I for all using (owner = auth.uid() and public.is_active_user()) with check (owner = auth.uid() and public.is_active_user())', t||'_rep', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t||'_admin', t);
  end loop;
end $$;

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select using (public.is_active_user());
drop policy if exists settings_admin on public.app_settings;
create policy settings_admin on public.app_settings for all using (public.is_admin()) with check (public.is_admin());

-- PEHLA ADMIN banane ke liye (app me signup karne ke baad, apna email daal kar run karein):
-- update public.profiles set role = 'admin', active = true where email = 'aapka@email.com';
