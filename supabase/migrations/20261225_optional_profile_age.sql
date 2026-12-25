-- New accounts have no confirmed age. Leave existing profiles untouched.
begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, age_range, tone_pref, detail_pref)
  values (new.id, null, 'santai', 'ringkas')
  on conflict (id) do nothing;
  return new;
end;
$$;

commit;
