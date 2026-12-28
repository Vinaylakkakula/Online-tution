-- Notifications, doubt alerts and question papers. Uses the people and batch from 10_rls_tests.sql:
-- ...0a admin, ...0b teacher of batch 1111..., ...0c student in it, ...0d student in another course.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false); EXECUTE format('SET ROLE %I', p_role); END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.told(p_who text, p_title text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*) FROM public.notifications WHERE user_id = ('00000000-0000-0000-0000-0000000000' || p_who)::uuid AND title = p_title $$;
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
UPDATE profiles SET is_active = true WHERE id::text LIKE '00000000-0000-0000-0000-00000000000_';
UPDATE course_enrollments SET is_active = true, access_mode = 'manual' WHERE batch_id = '11111111-0000-0000-0000-000000000001' AND student_id = '00000000-0000-0000-0000-00000000000c';
UPDATE batches SET teacher_id = '00000000-0000-0000-0000-00000000000b' WHERE id = '11111111-0000-0000-0000-000000000001';

-- Announcements
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
INSERT INTO announcements (id, title, content, target_audience, created_by) VALUES ('a0000000-0000-0000-0000-000000000001', 'Holiday tomorrow', 'No classes', 'students', auth.uid());
INSERT INTO announcements (title, content, target_audience, batch_id, created_by) VALUES ('Batch only', 'x', 'batch', '11111111-0000-0000-0000-000000000001', auth.uid());
INSERT INTO announcements (title, content, target_audience, created_by, expires_at) VALUES ('Too late', 'x', 'all', auth.uid(), NOW() - interval '1 day');
INSERT INTO announcements (title, content, target_audience, priority, created_by) VALUES ('For all', 'x', 'all', 'high', auth.uid());
SELECT pg_temp.ok(pg_temp.told('0c', 'Holiday tomorrow') = 1 AND pg_temp.told('0d', 'Holiday tomorrow') = 1 AND pg_temp.told('0b', 'Holiday tomorrow') = 0, 'a student announcement notifies every student and no teacher');
SELECT pg_temp.ok(pg_temp.told('0c', 'Batch only') = 1 AND pg_temp.told('0b', 'Batch only') = 1 AND pg_temp.told('0d', 'Batch only') = 0, 'a batch announcement reaches only that batch and its teacher');
SELECT pg_temp.ok(pg_temp.told('0c', 'Too late') = 0, 'an expired announcement notifies nobody');
SELECT pg_temp.ok(pg_temp.told('0b', 'For all') = 1 AND pg_temp.told('0a', 'For all') = 0, 'the person who posts is not notified');
UPDATE announcements SET is_active = false WHERE id = 'a0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0c', 'Holiday tomorrow') = 0, 'hiding an announcement removes its notifications');
UPDATE announcements SET is_active = true WHERE id = 'a0000000-0000-0000-0000-000000000001';
DELETE FROM announcements WHERE id = 'a0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0c', 'Holiday tomorrow') = 0, 'deleting an announcement removes its notifications');
RESET ROLE;

-- Doubts
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
INSERT INTO community_posts (id, author_id, batch_id, title, content, post_type) VALUES ('d0000000-0000-0000-0000-000000000001', auth.uid(), '11111111-0000-0000-0000-000000000001', 'What is a prime?', 'Please explain', 'doubt');
SELECT pg_temp.ok(pg_temp.told('0a', 'New doubt from Student One') = 1 AND pg_temp.told('0b', 'New doubt from Student One') = 1, 'a new doubt notifies the admin and the batch teacher');
SELECT pg_temp.ok(pg_temp.told('0c', 'New doubt from Student One') = 0 AND pg_temp.told('0d', 'New doubt from Student One') = 0, 'a new doubt does not notify students');
SELECT pg_temp.ok((SELECT count(*) FROM notifications WHERE user_id <> auth.uid()) = 0, 'a student cannot read anyone else''s notifications');
SELECT pg_temp.refused($$INSERT INTO notifications (user_id, title, message) VALUES ('00000000-0000-0000-0000-00000000000d', 'fake', 'x')$$, 'a student cannot send a notification');
SELECT pg_temp.refused($$SELECT notify_users(ARRAY['00000000-0000-0000-0000-00000000000d'::uuid], 'fake', 'x', 'x', NULL, 'x')$$, 'a student cannot call the notification sender');
RESET ROLE;
SELECT pg_temp.ok((SELECT action_url FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000b' AND source_key = 'doubt:d0000000-0000-0000-0000-000000000001') = '/teacher/community'
  AND (SELECT action_url FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000a' AND source_key = 'doubt:d0000000-0000-0000-0000-000000000001') = '/admin/community', 'each person is sent to their own doubts page');
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
INSERT INTO community_replies (post_id, author_id, content, is_faculty_reply) VALUES ('d0000000-0000-0000-0000-000000000001', auth.uid(), 'Only 1 and itself', true);
SELECT pg_temp.ok(pg_temp.told('0c', 'Your doubt has an answer') = 1, 'the student is notified of the answer');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
INSERT INTO community_replies (post_id, author_id, content) VALUES ('d0000000-0000-0000-0000-000000000001', auth.uid(), 'Is 2 prime?');
SELECT pg_temp.ok(pg_temp.told('0b', 'Student One replied on a doubt') = 1, 'a follow-up question notifies the teacher');
DELETE FROM community_posts WHERE id = 'd0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0b', 'Student One replied on a doubt') + pg_temp.told('0b', 'New doubt from Student One') = 0, 'deleting a doubt removes its notifications');
RESET ROLE;

-- Tests and question papers
INSERT INTO storage.objects (bucket_id, name) VALUES ('learning-materials', 'materials/11111111-0000-0000-0000-000000000001/paper.pdf');
INSERT INTO batches (id, name, course_id, start_date) SELECT '11111111-0000-0000-0000-000000000002', 'Class 9 A', id, CURRENT_DATE FROM courses WHERE slug = 'class-9-foundation' ON CONFLICT DO NOTHING;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
INSERT INTO tests (id, batch_id, title, status, created_by) VALUES ('e0000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'Unit 1', 'published', auth.uid());
SELECT pg_temp.ok(pg_temp.told('0c', 'New test') = 0, 'an empty test is not announced');
INSERT INTO test_questions (test_id, question_text) VALUES ('e0000000-0000-0000-0000-000000000001', 'Q1'), ('e0000000-0000-0000-0000-000000000001', 'Q2');
SELECT pg_temp.ok(pg_temp.told('0c', 'New test') = 1 AND pg_temp.told('0d', 'New test') = 0, 'a test is announced once, to its own students, when it has questions');
SELECT pg_temp.ok((SELECT question_count FROM tests WHERE id = 'e0000000-0000-0000-0000-000000000001') = 2, 'questions are counted');
INSERT INTO tests (id, batch_id, title, status, created_by, question_paper_path, question_paper_name) VALUES ('e0000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'Paper test', 'draft', auth.uid(), 'materials/11111111-0000-0000-0000-000000000001/paper.pdf', 'paper.pdf');
SELECT pg_temp.refused($$UPDATE tests SET question_paper_path = 'materials/11111111-0000-0000-0000-000000000002/other.pdf' WHERE id = 'e0000000-0000-0000-0000-000000000002'$$, 'a teacher cannot attach a file from another batch');
SELECT pg_temp.refused($$UPDATE tests SET question_paper_path = 'submissions/00000000-0000-0000-0000-00000000000d/x.pdf' WHERE id = 'e0000000-0000-0000-0000-000000000002'$$, 'a student''s submission cannot be attached as a paper');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.ok((SELECT count(*) FROM storage.objects WHERE name LIKE '%/paper.pdf') = 0 AND pg_temp.told('0c', 'Question paper ready') = 0, 'a draft paper stays hidden from students');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
UPDATE tests SET status = 'published' WHERE id = 'e0000000-0000-0000-0000-000000000002';
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.ok((SELECT count(*) FROM storage.objects WHERE name LIKE '%/paper.pdf') = 1 AND pg_temp.told('0c', 'Question paper ready') = 1, 'publishing opens the paper to the batch and notifies it');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000d');
SELECT pg_temp.ok((SELECT count(*) FROM storage.objects WHERE name LIKE '%/paper.pdf') = 0, 'students outside the batch cannot open the paper');
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT count(*) FROM storage.objects WHERE name LIKE '%/paper.pdf') = 0, 'visitors cannot open the paper');
RESET ROLE;
UPDATE tests SET question_paper_path = 'materials/11111111-0000-0000-0000-000000000001/paper.pdf' WHERE id = 'e0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0c', 'Question paper ready') = 2, 'adding a paper to a known test notifies again');
UPDATE tests SET status = 'draft' WHERE id = 'e0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0c', 'New test') = 0 AND pg_temp.told('0c', 'Question paper ready') = 1, 'unpublishing a test removes its notifications');

-- Other content and events
INSERT INTO assignments (batch_id, title, due_at) VALUES ('11111111-0000-0000-0000-000000000001', 'Worksheet 1', '2027-01-05 12:30+00');
SELECT pg_temp.ok((SELECT message FROM notifications WHERE user_id = '00000000-0000-0000-0000-00000000000c' AND title = 'New assignment' ORDER BY created_at DESC LIMIT 1) = 'Worksheet 1, due 5 Jan, 6:00 PM', 'an assignment is announced with its Indian due time');
INSERT INTO live_classes (id, batch_id, title, scheduled_at, status) VALUES ('f0000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'Algebra live', NOW() + interval '1 day', 'upcoming');
UPDATE live_classes SET scheduled_at = NOW() + interval '2 days' WHERE id = 'f0000000-0000-0000-0000-000000000001';
SELECT pg_temp.ok(pg_temp.told('0c', 'Live class scheduled') >= 1 AND pg_temp.told('0c', 'Live class time changed') = 1, 'a live class and a change of time are announced');
INSERT INTO exam_results (student_id, exam_name, marks_obtained, max_marks) VALUES ('00000000-0000-0000-0000-00000000000c', 'Unit test', 18, 20);
SELECT pg_temp.ok(pg_temp.told('0c', 'New result') >= 1 AND pg_temp.told('0d', 'New result') = 0, 'a result notifies only that student');
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-0000000000f9', 'new@test.local', '{"full_name":"New Kid","class_level":"Class 7"}');
SELECT pg_temp.ok(pg_temp.told('0a', 'New student registered') = 0, 'an unconfirmed sign-up does not notify');
UPDATE auth.users SET email_confirmed_at = NOW() WHERE id = '00000000-0000-0000-0000-0000000000f9';
SELECT pg_temp.ok((SELECT message FROM notifications WHERE source_key = 'student:00000000-0000-0000-0000-0000000000f9' AND user_id = '00000000-0000-0000-0000-00000000000a') = 'New Kid, Class 7', 'a confirmed student is announced to the admin');
SELECT pg_temp.as_user('anon', NULL);
INSERT INTO contact_submissions (full_name, email, message) VALUES ('Parent Two', 'p2@test.local', 'Please call me');
RESET ROLE;
SELECT pg_temp.ok(pg_temp.told('0a', 'New website message') >= 1, 'a website message notifies the admin');
SELECT pg_temp.ok(EXISTS (SELECT 1 FROM notifications WHERE type = 'admin' AND message LIKE '₹%from%') AND NOT EXISTS (SELECT 1 FROM email_outbox o JOIN notifications n ON n.id = o.notification_id WHERE n.type = 'admin'), 'a payment notifies the admin without an extra e-mail');
