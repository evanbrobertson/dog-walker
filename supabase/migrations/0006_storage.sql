-- Storage buckets + RLS. Uses Supabase's storage schema (installed by the self-host stack).
-- This migration is idempotent and no-ops cleanly if run against a DB without the Storage
-- extension (useful for the Postgres-only dev compose profile).
--
-- Path convention: <bucket>/<household_id>/<entity_id>/<filename>
--   pet-photos/<household_id>/<pet_id>/<uuid>.jpg
--   walk-photos/<household_id>/<walk_id>/<uuid>.jpg

do $$ begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'storage schema not present — skipping bucket creation (dev-only profile)';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('pet-photos', 'pet-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
    ('walk-photos', 'walk-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;

  -- Walker can read/write everything.
  execute $q$
    create policy if not exists walker_all_objects on storage.objects
      for all to authenticated
      using (app.is_walker()) with check (app.is_walker());
  $q$;

  -- Owners read their own household's folders. First path segment = household_id.
  execute $q$
    create policy if not exists owner_read_own_household_objects on storage.objects
      for select to authenticated
      using (
        bucket_id in ('pet-photos', 'walk-photos')
        and (storage.foldername(name))[1] = app.current_household_id()::text
      );
  $q$;

  -- Owners upload pet photos to their own household folder (for editing pet profiles).
  execute $q$
    create policy if not exists owner_upload_own_pet_photos on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'pet-photos'
        and (storage.foldername(name))[1] = app.current_household_id()::text
      );
  $q$;

  -- Walker uploads walk photos via service role only — no walker-client upload policy needed
  -- (photos are uploaded via signed URLs minted from the server).
end $$;
