-- सामग्री सिर्फ़ लॉगिन किए लोगों को मिले। Settings (नाम, लोगो आदि) सबको दिखती रहे।
drop policy if exists "read items" on public.items;
create policy "read items" on public.items for select
  using (section = 'settings' or auth.uid() is not null);
-- वापस सबके लिए खोलना हो: ऊपर की जगह  using (true)  रखें।
