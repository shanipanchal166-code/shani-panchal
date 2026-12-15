-- SD CLOSE 2.0: Super Admin, Team Admin और Audit Log
-- Supabase > SQL Editor में एक बार पूरा चलाएँ (दोबारा चलाना भी सुरक्षित है)।
-- पहले से मौजूद Admin अपने-आप Super Admin बनता है। कोई डेटा नहीं हटता।
begin;

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='admins' and column_name='role') then
    alter table public.admins add column role text not null default 'super';
    alter table public.admins alter column role set default 'none';
  end if;
end $$;
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check
  check (role in ('super','admin','education','shopping','content','none'));

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.admins where user_id = auth.uid() and role <> 'none' $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select public.my_role() is not null $$;

create or replace function public.can_edit(s text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case public.my_role()
    when 'super'     then true
    when 'admin'     then s <> 'settings'
    when 'education' then s in ('classes','material','mcq','exams','teachers','students','paid')
    when 'shopping'  then s in ('products','daily','paid')
    when 'content'   then s in ('banners','news','fun','videos','services','jobs')
    else false end, false) $$;

drop policy if exists "admin items" on public.items;
drop policy if exists "staff items" on public.items;
create policy "staff items" on public.items for all to authenticated
  using (public.can_edit(section)) with check (public.can_edit(section));

drop policy if exists "admin students" on public.students;
drop policy if exists "staff students" on public.students;
create policy "staff students" on public.students for all to authenticated
  using (public.can_edit('students')) with check (public.can_edit('students'));

drop policy if exists "admin files" on storage.objects;
drop policy if exists "staff upload files" on storage.objects;
drop policy if exists "owner manage files" on storage.objects;
create policy "staff upload files" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.is_admin());
create policy "owner manage files" on storage.objects for all to authenticated
  using (bucket_id = 'files' and public.my_role() in ('super','admin'))
  with check (bucket_id = 'files' and public.my_role() in ('super','admin'));

-- Audit Log: किसने, कब, क्या बदला
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who text, action text not null, place text, item text
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
drop policy if exists "super reads log" on public.audit_log;
create policy "super reads log" on public.audit_log for select to authenticated
  using (public.my_role() = 'super');

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;
  insert into public.audit_log (who, action, place, item) values (
    coalesce((select email from auth.users where id = auth.uid()), 'SQL Editor'),
    tg_op, coalesce(r->>'section', tg_table_name), coalesce(r->>'title', 'id ' || (r->>'id')));
  return null;
end $$;
drop trigger if exists items_log on public.items;
create trigger items_log after insert or update or delete on public.items
  for each row execute function public.log_change();
drop trigger if exists students_log on public.students;
create trigger students_log after insert or update or delete on public.students
  for each row execute function public.log_change();

-- Team: सिर्फ़ Super Admin
create or replace function public.team_list() returns table(email text, role text)
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'super' then raise exception 'सिर्फ़ Super Admin'; end if;
  return query select u.email::text, a.role from public.admins a
    join auth.users u on u.id = a.user_id order by a.role, u.email;
end $$;

create or replace function public.team_set(p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid; cur text;
begin
  if public.my_role() is distinct from 'super' then raise exception 'सिर्फ़ Super Admin'; end if;
  if p_role not in ('admin','education','shopping','content','none') then raise exception 'गलत role'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'यह ईमेल नहीं मिला। पहले Supabase में इसका खाता बनाएँ'; end if;
  select a.role into cur from public.admins a where a.user_id = uid;
  if cur = 'super' then raise exception 'Super Admin को बदला नहीं जा सकता'; end if;
  if p_role = 'none' then delete from public.admins where user_id = uid;
  else insert into public.admins (user_id, role) values (uid, p_role)
       on conflict (user_id) do update set role = excluded.role;
  end if;
  insert into public.audit_log (who, action, place, item) values (
    (select email from auth.users where id = auth.uid()), 'TEAM', p_role, p_email);
end $$;

revoke all on function public.team_list(), public.team_set(text,text) from public, anon;
grant execute on function public.team_list(), public.team_set(text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
