-- One device per student, and no second registration with the same e-mail.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN insufficient_privilege THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.device(p_user uuid, p_session uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, false);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'session_id', p_session)::text, false);
  SET ROLE authenticated;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.lessons() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM lessons WHERE title LIKE 'CB %' $$;
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);
-- ...0606 is a Class 6 student with a course (60_class_separation_tests.sql), ...000a an admin.
INSERT INTO auth.sessions (id, user_id, created_at) VALUES
 ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000606', NOW() - interval '2 hours'),
 ('d0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', NOW() - interval '2 hours'),
 ('d0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', NOW());
SELECT pg_temp.device('00000000-0000-0000-0000-000000000606', 'd0000000-0000-0000-0000-000000000001');
SELECT pg_temp.ok(session_current() AND pg_temp.lessons() > 0, 'a student signed in on one device works as usual');
RESET ROLE;
INSERT INTO auth.sessions (id, user_id, created_at) VALUES ('d0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000606', NOW());
SELECT pg_temp.device('00000000-0000-0000-0000-000000000606', 'd0000000-0000-0000-0000-000000000001');
SELECT pg_temp.ok(NOT session_current() AND pg_temp.lessons() = 0, 'after signing in on a second device, the first one loses the lessons at once');
RESET ROLE;
SELECT pg_temp.device('00000000-0000-0000-0000-000000000606', 'd0000000-0000-0000-0000-000000000002');
SELECT pg_temp.ok(session_current() AND pg_temp.lessons() > 0, 'the second device keeps working');
RESET ROLE;
SELECT pg_temp.device('00000000-0000-0000-0000-00000000000a', 'd0000000-0000-0000-0000-00000000000a');
SELECT pg_temp.ok(session_current(), 'admins may use several devices');
RESET ROLE;
DELETE FROM auth.sessions WHERE id = 'd0000000-0000-0000-0000-00000000000a';
SELECT pg_temp.device('00000000-0000-0000-0000-00000000000a', 'd0000000-0000-0000-0000-00000000000a');
SELECT pg_temp.ok(NOT session_current(), 'a sign-in that was ended no longer counts');
RESET ROLE;
UPDATE billing_settings SET one_device = false;
SELECT pg_temp.device('00000000-0000-0000-0000-000000000606', 'd0000000-0000-0000-0000-000000000001');
SELECT pg_temp.ok(session_current() AND pg_temp.lessons() > 0, 'an admin can switch the limit off');
SELECT pg_temp.refused($$SELECT email_registered('c6@test.local')$$, 'students cannot look up who has an account');
RESET ROLE;
UPDATE billing_settings SET one_device = true;
UPDATE auth.users SET email_confirmed_at = NOW() WHERE email = 'c6@test.local';
SELECT pg_temp.ok(email_registered('  C6@Test.local ') AND NOT email_registered('c7@test.local') AND NOT email_registered('nobody@test.local'), 'a registered e-mail is recognised in any spelling; an unfinished registration may be repeated');
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);
DELETE FROM auth.sessions;
