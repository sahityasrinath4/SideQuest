-- =========================================================================
-- SIDEQUEST Migration 004: Picture Perfect (Incremental & Non-Destructive)
-- Replaces Quest 4 with Picture Perfect while preserving all existing tables,
-- historical Lost in Transmission records, and the sidequest-drawings bucket.
-- Safe to run on an existing SIDEQUEST Supabase project.
-- =========================================================================

-- 1. Public storage bucket for host-uploaded Picture Perfect custom image sets
--    (Raster formats only; built-in static assets ship in /assets/picture-perfect/.)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sidequest-picture-perfect',
  'sidequest-picture-perfect',
  true,
  524288, -- 512 KB cap per image
  array['image/jpeg', 'image/webp', 'image/png']
)
on conflict (id) do nothing;

-- Public read access so player phones and the Common Display load custom sets fast
drop policy if exists "pp_images_read_public" on storage.objects;
create policy "pp_images_read_public" on storage.objects
  for select
  using (bucket_id = 'sidequest-picture-perfect');

-- Only allowlisted host admins can upload, update, or remove custom image sets
drop policy if exists "pp_images_admin_insert" on storage.objects;
create policy "pp_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'sidequest-picture-perfect'
    and public.is_app_admin()
  );

drop policy if exists "pp_images_admin_update" on storage.objects;
create policy "pp_images_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'sidequest-picture-perfect'
    and public.is_app_admin()
  )
  with check (
    bucket_id = 'sidequest-picture-perfect'
    and public.is_app_admin()
  );

drop policy if exists "pp_images_admin_delete" on storage.objects;
create policy "pp_images_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'sidequest-picture-perfect'
    and public.is_app_admin()
  );

-- 2. Private guess submission RPC storing ONLY imageId (never option letters)
--    Relies on existing submissions RLS so Guessers only see their own selection.
create or replace function public.sq_submit_picture_perfect_guess(
  p_quest_lineup_id uuid,
  p_step_index int,
  p_image_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.participants%rowtype;
  v_lineup public.quest_lineups%rowtype;
  v_clean_image_id text := trim(coalesce(p_image_id, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if p_step_index is null or p_step_index < 0 then
    raise exception 'Invalid round index.';
  end if;

  if char_length(v_clean_image_id) < 1 or char_length(v_clean_image_id) > 128 then
    raise exception 'Invalid image identifier.';
  end if;

  select * into v_lineup
  from public.quest_lineups
  where id = p_quest_lineup_id
    and quest_id = 'picture-perfect'
    and status = 'active'
  limit 1;

  if not found then
    raise exception 'Active Picture Perfect quest not found.';
  end if;

  select * into v_p
  from public.participants
  where room_id = v_lineup.room_id
    and auth_user_id = auth.uid()
  limit 1;

  if not found or v_p.team_id is null then
    raise exception 'Participant or team not found for this room.';
  end if;

  insert into public.submissions (
    room_id,
    quest_lineup_id,
    team_id,
    participant_id,
    step_index,
    payload,
    submitted_at
  )
  values (
    v_p.room_id,
    v_lineup.id,
    v_p.team_id,
    v_p.id,
    p_step_index,
    jsonb_build_object('imageId', v_clean_image_id),
    now()
  )
  on conflict (quest_lineup_id, participant_id, step_index)
  do update set
    payload = excluded.payload,
    submitted_at = now();
end;
$$;
