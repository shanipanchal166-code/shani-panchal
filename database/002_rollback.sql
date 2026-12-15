-- 002 को वापस लेना। डेटा नहीं हटता; Audit Log की तालिका बनी रहती है।
begin;
-- पहले Team सदस्य हटते हैं, वरना पुराने नियम में उन्हें पूरा अधिकार मिल जाएगा।
delete from public.admins where role <> 'super';
create or replace function public.is_admin() returns boolean
language sql security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
drop policy if exists "staff items" on public.items;
create policy "admin items" on public.items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "staff students" on public.students;
create policy "admin students" on public.students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "staff upload files" on storage.objects;
drop policy if exists "owner manage files" on storage.objects;
create policy "admin files" on storage.objects for all to authenticated
  using (bucket_id = 'files' and public.is_admin())
  with check (bucket_id = 'files' and public.is_admin());
drop trigger if exists items_log on public.items;
drop trigger if exists students_log on public.students;
alter table public.admins alter column role set default 'super';
notify pgrst, 'reload schema';
commit;
