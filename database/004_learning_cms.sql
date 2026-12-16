-- SD CLOSE चरण 1: सीखने की सामग्री का Dynamic CMS (Class/Exam → Subject → Chapter → Content)
-- Supabase > SQL Editor में एक बार पूरा चलाएँ (दोबारा चलाना सुरक्षित है; कोई पुराना डेटा नहीं छूता)।
-- पहले 001 और 002 चल चुके होने चाहिए। नए खाने सिर्फ़ जोड़े जाते हैं: items, students, admins जैसे पुराने हिस्से वैसे ही रहते हैं।
begin;

do $$ begin
  if to_regproc('public.my_role') is null or to_regproc('public.log_change') is null then
    raise exception 'पहले database/002_roles_audit.sql चलाएँ';
  end if;
end $$;

-- कौन CMS बदल सकता है: Super Admin, Admin और Education Manager
create or replace function public.can_manage_cms() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(public.my_role() in ('super','admin','education'), false) $$;

-- ===== तालिकाएँ =====
-- एक ही पेड़: कक्षा, परीक्षा, कोर्स, विषय, अध्याय, भाग... कितने भी स्तर, नाम Admin खुद लिखता है
create table if not exists public.cms_nodes (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.cms_nodes(id) on delete cascade,
  kind text not null default 'फ़ोल्डर' check (char_length(kind) between 1 and 40),
  title text not null check (char_length(title) between 1 and 200),
  description text,
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft','published')),
  access text not null default 'inherit' check (access in ('inherit','free','paid')),
  price numeric(10,2) check (price is null or price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cms_nodes_parent_idx on public.cms_nodes (parent_id, sort);

-- हर स्तर के अंदर की सामग्री: PDF, वीडियो, नोट्स, प्रश्न, MCQ...
create table if not exists public.cms_content (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references public.cms_nodes(id) on delete cascade,
  type text not null check (type in ('pdf','note','video','audio','image','question','mcq','link')),
  title text not null check (char_length(title) between 1 and 200),
  description text,
  sort int not null default 0,
  status text not null default 'draft' check (status in ('draft','published')),
  access text not null default 'inherit' check (access in ('inherit','free','paid')),
  price numeric(10,2) check (price is null or price >= 0),
  allow_download boolean not null default false,
  source_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cms_content_node_idx on public.cms_content (node_id, sort);

-- सामग्री का असली हिस्सा (फ़ाइल का रास्ता, लिंक, लिखा पाठ, MCQ) अलग तालिका में, ताकि Paid हिस्सा सर्वर पर बंद रहे
create table if not exists public.cms_content_data (
  content_id uuid primary key references public.cms_content(id) on delete cascade,
  body text,
  url text,
  file_path text,
  file_name text,
  extra jsonb
);
create index if not exists cms_content_data_file_idx on public.cms_content_data (file_path);

-- किस विद्यार्थी को किस हिस्से का Access है (भुगतान या Admin की ओर से)
create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id uuid references public.cms_nodes(id) on delete cascade,
  content_id uuid references public.cms_content(id) on delete cascade,
  expires_at timestamptz,
  source text not null default 'admin',
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (node_id is not null or content_id is not null)
);
create index if not exists entitlements_user_idx on public.entitlements (user_id, node_id);
create index if not exists entitlements_content_idx on public.entitlements (user_id, content_id);

create or replace function public.cms_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists cms_nodes_touch on public.cms_nodes;
create trigger cms_nodes_touch before update on public.cms_nodes for each row execute function public.cms_touch();
drop trigger if exists cms_content_touch on public.cms_content;
create trigger cms_content_touch before update on public.cms_content for each row execute function public.cms_touch();

-- ===== भीतरी सहायक फ़ंक्शन (सीधे बाहर से नहीं बुलाए जा सकते) =====
-- depth 0 = वह खुद, फिर ऊपर के माता-पिता
create or replace function public.cms_chain(p_node uuid)
returns table(id uuid, parent_id uuid, status text, access text, price numeric, title text, depth int)
language sql stable security definer set search_path = '' as $$
  with recursive c as (
    select n.id, n.parent_id, n.status, n.access, n.price, n.title, 0 as depth
      from public.cms_nodes n where n.id = p_node
    union all
    select n.id, n.parent_id, n.status, n.access, n.price, n.title, c.depth + 1
      from public.cms_nodes n join c on n.id = c.parent_id where c.depth < 20)
  select * from c $$;

-- सबसे पास का स्तर जिसने Free/Paid तय किया है; वह Paid हो तभी एक पंक्ति लौटती है
create or replace function public.cms_paid_src(p_node uuid)
returns table(id uuid, title text, price numeric)
language sql stable security definer set search_path = '' as $$
  select x.id, x.title, x.price from (
    select c.* from public.cms_chain(p_node) c where c.access <> 'inherit' order by c.depth limit 1) x
  where x.access = 'paid' $$;

create or replace function public.cms_visible(p_node uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select bool_and(c.status = 'published') from public.cms_chain(p_node) c), false) $$;

create or replace function public.cms_entitled(p_node uuid, p_content uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = auth.uid()
      and (e.expires_at is null or e.expires_at > now())
      and ((p_content is not null and e.content_id = p_content)
           or e.node_id in (select c.id from public.cms_chain(p_node) c))) $$;

revoke all on function public.cms_chain(uuid), public.cms_paid_src(uuid), public.cms_entitled(uuid, uuid)
  from public, anon, authenticated;

-- ===== बाहर से इस्तेमाल होने वाले फ़ंक्शन =====
create or replace function public.cms_can_read_content(p_content uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_manage_cms() or exists (
    select 1 from public.cms_content c
    where c.id = p_content and c.status = 'published' and public.cms_visible(c.node_id)
      and (c.access = 'free'
           or (c.access = 'inherit' and not exists (select 1 from public.cms_paid_src(c.node_id)))
           or public.cms_entitled(c.node_id, c.id))) $$;

create or replace function public.cms_can_read_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_manage_cms() or exists (
    select 1 from public.cms_content_data d
    where d.file_path = p_name and public.cms_can_read_content(d.content_id)) $$;

-- विद्यार्थी की स्क्रीन के लिए: किसी स्तर के अंदर के उप-स्तर (parent NULL = सबसे ऊपर की कक्षाएँ/परीक्षाएँ)
create or replace function public.cms_children(p_parent uuid)
returns table(id uuid, kind text, title text, description text, sort int, status text, access text,
              price numeric, paid boolean, locked boolean, n_nodes int, n_items int)
language sql stable security definer set search_path = '' as $$
  select n.id, n.kind, n.title, n.description, n.sort, n.status, n.access, n.price,
         s.paid,
         (s.paid and not m.mg and not public.cms_entitled(n.id, null)),
         (select count(*)::int from public.cms_nodes c where c.parent_id = n.id and (m.mg or c.status = 'published')),
         (select count(*)::int from public.cms_content x where x.node_id = n.id and (m.mg or x.status = 'published'))
  from public.cms_nodes n
  cross join (select public.can_manage_cms() as mg) m
  cross join lateral (select exists (select 1 from public.cms_paid_src(n.id)) as paid) s
  where n.parent_id is not distinct from p_parent
    and (m.mg or (n.status = 'published' and public.cms_visible(n.id)))
  order by n.sort, n.title $$;

create or replace function public.cms_items(p_node uuid)
returns table(id uuid, type text, title text, description text, sort int, status text, access text,
              allow_download boolean, price numeric, paid boolean, locked boolean,
              buy_title text, buy_price numeric, has_file boolean, source_note text)
language sql stable security definer set search_path = '' as $$
  select x.id, x.type, x.title, x.description, x.sort, x.status, x.access, x.allow_download, x.price,
         s.paid,
         (s.paid and not m.mg and not public.cms_entitled(x.node_id, x.id)),
         case when x.access = 'paid' then x.title else (select p.title from public.cms_paid_src(x.node_id) p) end,
         case when x.access = 'paid' then x.price else (select p.price from public.cms_paid_src(x.node_id) p) end,
         exists (select 1 from public.cms_content_data d where d.content_id = x.id and d.file_path is not null),
         x.source_note
  from public.cms_content x
  cross join (select public.can_manage_cms() as mg) m
  cross join lateral (select (x.access = 'paid'
        or (x.access = 'inherit' and exists (select 1 from public.cms_paid_src(x.node_id)))) as paid) s
  where x.node_id = p_node
    and (m.mg or (x.status = 'published' and public.cms_visible(x.node_id)))
  order by x.sort, x.title $$;

-- ऊपर का रास्ता (Breadcrumb)
create or replace function public.cms_path(p_node uuid)
returns table(id uuid, kind text, title text, depth int)
language sql stable security definer set search_path = '' as $$
  select c.id, n.kind, c.title, c.depth
  from public.cms_chain(p_node) c join public.cms_nodes n on n.id = c.id
  where public.can_manage_cms() or public.cms_visible(p_node)
  order by c.depth desc $$;

-- हटाने से पहले: किसी स्तर के नीचे की सारी फ़ाइलों के रास्ते (ताकि Storage से भी हटें)
create or replace function public.cms_subtree_files(p_node uuid) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_manage_cms() then raise exception 'अनुमति नहीं है'; end if;
  return query
    with recursive t as (
      select n.id from public.cms_nodes n where n.id = p_node
      union all select n.id from public.cms_nodes n join t on n.parent_id = t.id)
    select d.file_path from public.cms_content_data d
      join public.cms_content c on c.id = d.content_id
      where c.node_id in (select id from t) and d.file_path is not null;
end $$;

-- Super Admin: किसी विद्यार्थी को Access देना (दिनों में; 0 या खाली = हमेशा के लिए)
create or replace function public.cms_grant(p_email text, p_node uuid, p_content uuid, p_days int, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid; exp timestamptz;
begin
  if public.my_role() is distinct from 'super' then raise exception 'सिर्फ़ Super Admin'; end if;
  select u.id into uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if uid is null then raise exception 'यह ईमेल नहीं मिला। विद्यार्थी को पहले अपना खाता बनाना होगा'; end if;
  if p_node is null and p_content is null then raise exception 'कुछ चुनें जिसका Access देना है'; end if;
  exp := case when p_days is null or p_days <= 0 then null else now() + make_interval(days => p_days) end;
  insert into public.entitlements (user_id, node_id, content_id, expires_at, source, note, created_by)
    values (uid, p_node, p_content, exp, 'admin', nullif(trim(p_note), ''), auth.uid());
end $$;

create or replace function public.cms_entitlements(p_node uuid)
returns table(id uuid, email text, expires_at timestamptz, source text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'super' then raise exception 'सिर्फ़ Super Admin'; end if;
  return query select e.id, u.email::text, e.expires_at, e.source, e.note, e.created_at
    from public.entitlements e join auth.users u on u.id = e.user_id
    where e.node_id = p_node order by e.created_at desc;
end $$;

create or replace function public.cms_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'super' then raise exception 'सिर्फ़ Super Admin'; end if;
  delete from public.entitlements where id = p_id;
end $$;

revoke all on function public.can_manage_cms(), public.cms_can_read_content(uuid), public.cms_can_read_file(text),
  public.cms_visible(uuid), public.cms_children(uuid), public.cms_items(uuid), public.cms_path(uuid),
  public.cms_subtree_files(uuid), public.cms_grant(text, uuid, uuid, int, text),
  public.cms_entitlements(uuid), public.cms_revoke(uuid) from public, anon;
grant execute on function public.can_manage_cms(), public.cms_can_read_content(uuid), public.cms_can_read_file(text),
  public.cms_visible(uuid), public.cms_children(uuid), public.cms_items(uuid), public.cms_path(uuid),
  public.cms_subtree_files(uuid), public.cms_grant(text, uuid, uuid, int, text),
  public.cms_entitlements(uuid), public.cms_revoke(uuid) to authenticated;

-- ===== सुरक्षा के ताले (RLS): सब कुछ सिर्फ़ Login के बाद =====
alter table public.cms_nodes enable row level security;
alter table public.cms_content enable row level security;
alter table public.cms_content_data enable row level security;
alter table public.entitlements enable row level security;
revoke all on public.cms_nodes, public.cms_content, public.cms_content_data, public.entitlements from anon, authenticated;
grant select, insert, update, delete on public.cms_nodes, public.cms_content, public.cms_content_data to authenticated;
grant select, insert, update, delete on public.entitlements to authenticated;

drop policy if exists "cms nodes read" on public.cms_nodes;
create policy "cms nodes read" on public.cms_nodes for select to authenticated
  using (public.can_manage_cms() or (status = 'published' and public.cms_visible(id)));
drop policy if exists "cms nodes write" on public.cms_nodes;
create policy "cms nodes write" on public.cms_nodes for all to authenticated
  using (public.can_manage_cms()) with check (public.can_manage_cms());

drop policy if exists "cms content read" on public.cms_content;
create policy "cms content read" on public.cms_content for select to authenticated
  using (public.can_manage_cms() or (status = 'published' and public.cms_visible(node_id)));
drop policy if exists "cms content write" on public.cms_content;
create policy "cms content write" on public.cms_content for all to authenticated
  using (public.can_manage_cms()) with check (public.can_manage_cms());

drop policy if exists "cms data read" on public.cms_content_data;
create policy "cms data read" on public.cms_content_data for select to authenticated
  using (public.cms_can_read_content(content_id));
drop policy if exists "cms data write" on public.cms_content_data;
create policy "cms data write" on public.cms_content_data for all to authenticated
  using (public.can_manage_cms()) with check (public.can_manage_cms());

drop policy if exists "own entitlements" on public.entitlements;
create policy "own entitlements" on public.entitlements for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'super');
drop policy if exists "super entitlements write" on public.entitlements;
create policy "super entitlements write" on public.entitlements for all to authenticated
  using (public.my_role() = 'super') with check (public.my_role() = 'super');

-- ===== निजी Storage: असली फ़ाइलों का सार्वजनिक लिंक कभी नहीं =====
insert into storage.buckets (id, name, public) values ('learn-private', 'learn-private', false)
  on conflict (id) do update set public = false;
drop policy if exists "cms files read" on storage.objects;
create policy "cms files read" on storage.objects for select to authenticated
  using (bucket_id = 'learn-private' and public.cms_can_read_file(name));
drop policy if exists "cms files write" on storage.objects;
create policy "cms files write" on storage.objects for all to authenticated
  using (bucket_id = 'learn-private' and public.can_manage_cms())
  with check (bucket_id = 'learn-private' and public.can_manage_cms());

-- ===== Audit Log में हर बदलाव =====
drop trigger if exists cms_nodes_log on public.cms_nodes;
create trigger cms_nodes_log after insert or update or delete on public.cms_nodes
  for each row execute function public.log_change();
drop trigger if exists cms_content_log on public.cms_content;
create trigger cms_content_log after insert or update or delete on public.cms_content
  for each row execute function public.log_change();
drop trigger if exists entitlements_log on public.entitlements;
create trigger entitlements_log after insert or update or delete on public.entitlements
  for each row execute function public.log_change();

notify pgrst, 'reload schema';
commit;
