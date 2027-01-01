-- Private video, queue and limits. Runs after 20_billing_tests.sql.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false); EXECUTE format('SET ROLE %I', p_role); END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text, p_like text DEFAULT '') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN
    IF SQLERRM !~* p_like THEN RAISE EXCEPTION 'FAIL: % (got: %)', p_msg, SQLERRM; END IF;
    RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
INSERT INTO video_assets (id, uploaded_by, original_name, original_key, mime_type, size_bytes, status, output_prefix) VALUES
 ('55555555-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'a.mp4', 'originals/1/a.mp4', 'video/mp4', 10, 'uploaded', NULL),
 ('55555555-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'b.mp4', 'originals/2/b.mp4', 'video/mp4', 10, 'uploaded', NULL);
INSERT INTO lessons (id, title, course_id, is_published, video_asset_id) SELECT '66666666-0000-0000-0000-000000000001', 'Private video', id, true, '55555555-0000-0000-0000-000000000001' FROM courses WHERE slug = 'class-8-foundation';

SELECT id AS j1 FROM claim_video_job() \gset
SELECT id AS j2 FROM claim_video_job() \gset
SELECT pg_temp.ok(:'j1' <> :'j2' AND NOT EXISTS (SELECT 1 FROM claim_video_job()), 'each video job goes to one worker');
UPDATE video_assets SET locked_at = NOW() - interval '11 minutes' WHERE id = :'j1';
SELECT pg_temp.ok((SELECT id FROM claim_video_job()) = :'j1', 'a job whose worker died is picked up again');

SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.refused($$SELECT touch_playback('66666666-0000-0000-0000-000000000001')$$, 'a video that is still processing cannot be played', 'prepared');
RESET ROLE;
UPDATE video_assets SET status = 'ready', output_prefix = 'hls/1' WHERE id = '55555555-0000-0000-0000-000000000001';
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT touch_playback('66666666-0000-0000-0000-000000000001')->>'session' AS s1 \gset
SELECT touch_playback('66666666-0000-0000-0000-000000000001', NULL, '77777777-0000-0000-0000-000000000001')->>'session' AS s2 \gset
SELECT pg_temp.ok(touch_playback('66666666-0000-0000-0000-000000000001', NULL, '77777777-0000-0000-0000-000000000001') IS NOT NULL, 'reloading or changing lesson on one device does not use up another');
SELECT pg_temp.refused($$SELECT touch_playback('66666666-0000-0000-0000-000000000001')$$, 'a third device is refused', 'already playing');
SELECT pg_temp.ok(touch_playback('66666666-0000-0000-0000-000000000001', :'s1')->>'session' = :'s1', 'a playing device keeps its session');
SELECT pg_temp.ok((SELECT count(*) FROM video_assets) = 0 AND (SELECT count(*) FROM playback_sessions) = 0, 'students cannot read storage keys or viewing logs');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-0000000000e1');
SELECT pg_temp.refused($$SELECT touch_playback('66666666-0000-0000-0000-000000000001')$$, 'no playback without a live subscription', 'access');
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.refused($$SELECT touch_playback('66666666-0000-0000-0000-000000000001')$$, 'no playback without signing in');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
SELECT pg_temp.refused($$INSERT INTO lessons (title, batch_id, uploaded_by, video_asset_id) VALUES ('x', '11111111-0000-0000-0000-000000000001', auth.uid(), '55555555-0000-0000-0000-000000000002')$$, 'a teacher cannot attach someone else''s video', 'you uploaded');
INSERT INTO lessons (title, batch_id, uploaded_by, video_asset_id) VALUES ('Mine', '11111111-0000-0000-0000-000000000001', auth.uid(), '55555555-0000-0000-0000-000000000001');
SELECT pg_temp.ok(true, 'a teacher can attach their own video');
RESET ROLE;

SELECT pg_temp.ok(hit_rate_limit('t', 2, 3600) AND hit_rate_limit('t', 2, 3600) AND NOT hit_rate_limit('t', 2, 3600), 'rate limit blocks after the maximum');
SELECT count(*) AS queued FROM email_outbox \gset
SELECT count(*) AS claimed FROM claim_email_batch(100) \gset
SELECT pg_temp.ok(:queued > 0 AND :claimed = :queued AND NOT EXISTS (SELECT 1 FROM claim_email_batch(100)), 'payment notices are queued for e-mail and claimed once');
