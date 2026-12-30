-- Profile photos. People come from 10_rls_tests.sql: ...0a admin, ...0b teacher, ...0c and ...0d students.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false); EXECUTE format('SET ROLE %I', p_role); END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN insufficient_privilege THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
UPDATE profiles SET is_active = true WHERE id::text LIKE '00000000-0000-0000-0000-00000000000_';
SELECT pg_temp.ok((SELECT NOT public FROM storage.buckets WHERE id = 'avatars'), 'profile photos are in a private bucket');

SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', '00000000-0000-0000-0000-00000000000c/1.webp');
UPDATE profiles SET avatar_url = '00000000-0000-0000-0000-00000000000c/1.webp' WHERE id = auth.uid();
SELECT pg_temp.ok((SELECT avatar_url IS NOT NULL FROM profiles WHERE id = auth.uid()) AND (SELECT count(*) = 1 FROM storage.objects WHERE bucket_id = 'avatars'), 'a student can add their own photo');
SELECT pg_temp.refused($q$INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', '00000000-0000-0000-0000-00000000000d/x.webp')$q$, 'a student cannot add a photo for someone else');
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000d');
SELECT pg_temp.ok((SELECT count(*) = 0 FROM storage.objects WHERE bucket_id = 'avatars'), 'another student cannot open the photo');
DELETE FROM storage.objects WHERE bucket_id = 'avatars';
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT count(*) = 0 FROM storage.objects WHERE bucket_id = 'avatars'), 'visitors cannot open the photo');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT pg_temp.ok((SELECT count(*) = 1 FROM storage.objects WHERE bucket_id = 'avatars'), 'another student could not delete it, and an admin can open it');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
DELETE FROM storage.objects WHERE bucket_id = 'avatars';
SELECT pg_temp.ok((SELECT count(*) = 0 FROM storage.objects WHERE bucket_id = 'avatars'), 'a student can delete their own photo');
RESET ROLE;

-- The built-in 3D school kids banner background
INSERT INTO homepage_banners (name, background_type, sort_order) VALUES ('Kids', 'kids3d', 9);
SELECT pg_temp.ok((SELECT background_type = 'kids3d' FROM homepage_banners WHERE name = 'Kids'), 'a banner can use the 3D school kids background');
DELETE FROM homepage_banners WHERE name = 'Kids';
