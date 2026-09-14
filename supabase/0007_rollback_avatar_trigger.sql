-- LiftTrove: rollback of the 0007 server-side validation trigger.
-- Restores the pre-0007 behaviour: uploads validated only by the bucket RLS
-- policies (authenticated users, 5 MB, image/jpeg|png|webp|gif).
-- Keeps the bucket + policies; drops only the trigger + function.
-- Idempotent: safe to run multiple times.

drop trigger if exists validate_avatar_object_before_insert on storage.objects;
drop trigger if exists validate_avatar_object_before_update on storage.objects;

drop function if exists public.validate_avatar_object();