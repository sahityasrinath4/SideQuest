-- =========================================================================
-- SIDEQUEST Migration 006: Authorize Host Admin UID
-- Safely adds the specified Supabase Auth User UID to public.app_admins
-- without bypassing password authentication or modifying existing data.
-- =========================================================================

do $$
declare
  v_email text;
begin
  select email into v_email
  from auth.users
  where id = '7dc16394-6ece-4a05-a161-d1bc8ba172f8'::uuid;

  if v_email is null then
    raise notice 'User UID 7dc16394-6ece-4a05-a161-d1bc8ba172f8 was not found in auth.users. Create that user under Authentication -> Users first, then re-run this script.';
  else
    insert into public.app_admins (user_id, email)
    values ('7dc16394-6ece-4a05-a161-d1bc8ba172f8'::uuid, v_email)
    on conflict (user_id) do update
      set email = excluded.email;
    raise notice 'Authorized host admin % (7dc16394-6ece-4a05-a161-d1bc8ba172f8) in public.app_admins.', v_email;
  end if;
end $$;
