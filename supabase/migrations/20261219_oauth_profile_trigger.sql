-- Ensure every new OAuth or email user gets an initial profile row safely.
begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, age_range, tone_pref, detail_pref)
  values (new.id, 'dewasa_muda', 'santai', 'ringkas')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

commit;
