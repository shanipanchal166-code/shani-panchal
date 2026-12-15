-- SD CLOSE: शुरुआती ढाँचा (पहले ही चलाया जा चुका है; नए प्रोजेक्ट के लिए)
create table public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;

create function public.is_admin() returns boolean
language sql security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create table public.items (
  id bigint generated always as identity primary key,
  section text not null, title text not null, details text,
  url text, price numeric, extra jsonb,
  created_at timestamptz default now()
);
alter table public.items enable row level security;
grant select on public.items to anon, authenticated;
grant insert, update, delete on public.items to authenticated;
create policy "read items" on public.items for select using (true);
create policy "admin items" on public.items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table public.students (
  id bigint generated always as identity primary key,
  name text not null, class text, note text
);
alter table public.students enable row level security;
grant select, insert, update, delete on public.students to authenticated;
create policy "admin students" on public.students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public) values ('files','files',true);
create policy "admin files" on storage.objects for all to authenticated
  using (bucket_id = 'files' and public.is_admin())
  with check (bucket_id = 'files' and public.is_admin());
