-- Subscriptions, payments and banners. Runs after 10_rls_tests.sql (uses its users and courses).
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false); EXECUTE format('SET ROLE %I', p_role); END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
-- Expect a statement to be refused.
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-0000000000e1', 'buyer@test.local', '{"full_name":"Buyer"}');
\set buyer '''00000000-0000-0000-0000-0000000000e1'''
\set admin '''00000000-0000-0000-0000-00000000000a'''
SELECT id AS maths FROM courses WHERE slug = 'class-8-foundation' \gset
SELECT id AS physics FROM courses WHERE slug = 'class-10-board-preparation' \gset
SELECT COALESCE(:'physics', '') <> '' AS okp \gset
INSERT INTO pricing_plans (id, name, course_id, price, billing_period, discount_type, discount_value, is_purchasable, duration_days, status) VALUES
 ('33333333-0000-0000-0000-000000000001', 'Monthly', :'maths', 1000, 'month', 'percent', 10, true, NULL, 'published'),
 ('33333333-0000-0000-0000-000000000002', 'Quarterly', :'physics', 2500, 'quarter', 'none', 0, true, NULL, 'published'),
 ('33333333-0000-0000-0000-000000000003', 'Draft plan', :'maths', 1, 'month', 'none', 0, true, NULL, 'draft'),
 ('33333333-0000-0000-0000-000000000004', '45 days', :'maths', 1200, 'custom', 'none', 0, true, 45, 'published');

SELECT pg_temp.ok((SELECT amount_paise FROM plan_quote('33333333-0000-0000-0000-000000000001')) = 90000, 'price comes from the database, discount applied');
SELECT pg_temp.ok((SELECT months FROM plan_quote('33333333-0000-0000-0000-000000000002')) = 3 AND (SELECT days FROM plan_quote('33333333-0000-0000-0000-000000000004')) = 45, 'quarterly and custom durations');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM plan_quote('33333333-0000-0000-0000-000000000003')), 'an unpublished plan cannot be bought');

INSERT INTO lessons (title, course_id, is_published) VALUES ('Maths recording', :'maths', true), ('Physics recording', :'physics', true);
-- What the server stores when it creates a Razorpay order
CREATE OR REPLACE FUNCTION pg_temp.make_order(p_order text, p_plan uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO payments (student_id, course_id, plan_id, amount, amount_paise, currency, provider, provider_order_id, plan_snapshot)
  SELECT '00000000-0000-0000-0000-0000000000e1', q.course_id, q.plan_id, q.amount_paise / 100.0, q.amount_paise, q.currency, 'razorpay', p_order, jsonb_build_object('name', q.name, 'months', q.months, 'days', q.days) FROM plan_quote(p_plan) q $$;
SELECT pg_temp.make_order('order_A', '33333333-0000-0000-0000-000000000001');

SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT count(*) FROM lessons) = 0, 'no access while the payment is pending');
SELECT pg_temp.refused($$SELECT fulfil_payment('order_A','pay_x',90000,'INR')$$, 'a student cannot mark a payment as paid');
SELECT pg_temp.refused($$INSERT INTO subscriptions (student_id, course_id, ends_at) SELECT auth.uid(), id, NOW() + interval '9 years' FROM courses LIMIT 1$$, 'a student cannot create a subscription');
SELECT pg_temp.refused($$INSERT INTO payments (student_id, course_id, amount, status) SELECT auth.uid(), id, 1, 'completed' FROM courses LIMIT 1$$, 'a student cannot create a payment');
SELECT pg_temp.refused($$INSERT INTO course_enrollments (student_id, course_id) SELECT auth.uid(), id FROM courses LIMIT 1$$, 'a student cannot enrol without paying');
SELECT pg_temp.refused($$SELECT admin_manage_subscription(auth.uid(), (SELECT id FROM courses LIMIT 1), 'grant', 30, 'free please')$$, 'a student cannot grant access');
SELECT pg_temp.refused($$SELECT has_course_access('00000000-0000-0000-0000-00000000000c', (SELECT id FROM courses LIMIT 1))$$, 'a student cannot probe another student''s access');
RESET ROLE;

SELECT fail_payment('order_A', 'card declined');
SELECT pg_temp.ok((SELECT status FROM payments WHERE provider_order_id='order_A') = 'failed' AND NOT EXISTS (SELECT 1 FROM subscriptions), 'a failed payment creates no subscription');
SELECT pg_temp.refused($$SELECT fulfil_payment('order_A','pay_A',100,'INR')$$, 'a payment with the wrong amount is refused');
SELECT pg_temp.refused($$SELECT refund_payment('pay_A','rfnd_0',90000)$$, 'a refund event before the capture event is retried, not lost');

SET ROLE service_role;
SELECT fulfil_payment('order_A', 'pay_A', 90000, 'INR') AS r \gset
RESET ROLE;
SELECT pg_temp.ok((SELECT ends_at::date FROM subscriptions WHERE student_id=:buyer AND course_id=:'maths') = (NOW() + interval '1 month')::date, 'late success after a failed attempt activates one month');
SELECT ends_at AS e1 FROM subscriptions WHERE student_id=:buyer AND course_id=:'maths' \gset
SELECT pg_temp.ok((fulfil_payment('order_A', 'pay_A', 90000, 'INR')->>'already')::boolean, 'duplicate webhook is recognised');
SELECT pg_temp.ok(NOT fail_payment('order_A', 'late failure event'), 'an out-of-order failure cannot undo a success');
SELECT pg_temp.ok((SELECT ends_at FROM subscriptions WHERE student_id=:buyer) = :'e1' AND (SELECT count(*) FROM subscriptions) = 1 AND (SELECT count(*) FROM invoices) = 1, 'no extra time, subscription or invoice from duplicates');

SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT string_agg(title, ',') FROM lessons) = 'Maths recording', 'access to the paid course only');
SELECT pg_temp.ok((SELECT count(*) FROM subscriptions) = 1 AND (SELECT count(*) FROM invoices) = 1 AND (SELECT count(*) FROM payments) = 1, 'student sees own subscription, invoice and payment');
SELECT pg_temp.ok((SELECT count(*) FROM audit_logs) = 0 AND (SELECT count(*) FROM payment_webhook_events) = 0, 'student cannot read audit or webhook records');
UPDATE subscriptions SET ends_at = NOW() + interval '5 years';
RESET ROLE;
SELECT pg_temp.ok((SELECT ends_at FROM subscriptions WHERE student_id=:buyer) = :'e1', 'a student cannot change an expiry date');
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000d');
SELECT pg_temp.ok((SELECT count(*) FROM subscriptions) + (SELECT count(*) FROM invoices) + (SELECT count(*) FROM payments) = 0, 'other students see none of it');
RESET ROLE;

-- Independent course, then early renewal
SELECT pg_temp.make_order('order_B', '33333333-0000-0000-0000-000000000002'); SELECT fulfil_payment('order_B','pay_B',250000,'INR') AS r \gset
SELECT pg_temp.make_order('order_C', '33333333-0000-0000-0000-000000000001'); SELECT fulfil_payment('order_C','pay_C',90000,'INR') AS r \gset
SELECT pg_temp.ok((SELECT ends_at FROM subscriptions WHERE student_id=:buyer AND course_id=:'maths') = :'e1'::timestamptz + interval '1 month', 'renewing early adds to the remaining time');
SELECT pg_temp.ok((SELECT ends_at::date FROM subscriptions WHERE student_id=:buyer AND course_id=:'physics') = (NOW() + interval '3 months')::date, 'renewing one course leaves the other alone');

-- Cancelling renewal keeps paid access
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT set_auto_renew(id, false) FROM subscriptions WHERE course_id = :'maths';
SELECT pg_temp.ok((SELECT count(*) FROM lessons) = 2, 'cancelling renewal keeps the paid access');
RESET ROLE;

-- Expiry is enforced at read time, with no scheduled job
UPDATE subscriptions SET starts_at = NOW() - interval '40 days', ends_at = NOW() - interval '1 hour' WHERE student_id=:buyer AND course_id=:'maths';
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT string_agg(title, ',') FROM lessons) = 'Physics recording', 'access ends at expiry without any job running');
RESET ROLE;
UPDATE billing_settings SET grace_days = 2;
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT count(*) FROM lessons) = 2, 'the configured grace period applies');
RESET ROLE;
UPDATE billing_settings SET grace_days = 0;

-- Reminders are idempotent
SELECT pg_temp.ok((run_daily_maintenance()->>'reminders')::int = 1 AND (run_daily_maintenance()->>'reminders')::int = 0, 'running the daily job twice sends one notice');

-- Full refund takes back that payment's time
SELECT refund_payment('pay_B','rfnd_1',100000) AS r \gset
SELECT pg_temp.ok((SELECT status FROM payments WHERE provider_order_id='order_B') = 'completed', 'a partial refund keeps access');
SELECT refund_payment('pay_B','rfnd_2',150000) AS r \gset
SELECT refund_payment('pay_B','rfnd_2',150000) AS r \gset
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT count(*) FROM lessons) = 0 AND (SELECT refunded_paise FROM payments WHERE provider_order_id='order_B') = 250000, 'a full refund removes access; duplicate refund events count once');
RESET ROLE;

-- Admin actions
SELECT pg_temp.as_user('authenticated', :admin);
SELECT pg_temp.refused($$SELECT admin_manage_subscription('00000000-0000-0000-0000-0000000000e1', (SELECT id FROM courses WHERE slug='class-8-foundation'), 'grant', 30, '')$$, 'an admin must give a reason');
SELECT admin_manage_subscription(:buyer, :'maths', 'extend', 10, 'Compensation for a cancelled class') AS r \gset
SELECT pg_temp.ok((SELECT ends_at::date FROM subscriptions WHERE student_id=:buyer AND course_id=:'maths') = (NOW() + interval '10 days')::date, 'admin extension of an expired subscription starts today');
SELECT pg_temp.ok(EXISTS (SELECT 1 FROM audit_logs WHERE action='subscription.extend' AND actor_id=:admin AND reason LIKE 'Compensation%'), 'the extension is audited with actor and reason');
DELETE FROM audit_logs;
UPDATE payments SET amount = 1;
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM payments WHERE amount = 1), 'admins cannot edit online payment records');
SELECT admin_manage_subscription(:buyer, :'maths', 'suspend', NULL, 'Account under review') AS r \gset
RESET ROLE;
SELECT pg_temp.ok(EXISTS (SELECT 1 FROM audit_logs WHERE action='subscription.extend'), 'an admin cannot delete audit entries');
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.ok((SELECT count(*) FROM lessons) = 0, 'suspended students lose access at once');
SELECT pg_temp.refused('SELECT admin_billing_summary()', 'students cannot read revenue');
RESET ROLE;

-- Enrollments from before this release are unchanged
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.ok((SELECT string_agg(title, ',') FROM lessons) = 'Maths recording', 'existing manual enrollment keeps working with no expiry');
RESET ROLE;

-- Homepage banners
SELECT pg_temp.as_user('authenticated', :admin);
INSERT INTO homepage_banners (id, name, sort_order) VALUES ('44444444-0000-0000-0000-000000000001', 'Admissions', 2);
SELECT cms_publish('homepage_banners', '44444444-0000-0000-0000-000000000001') AS r \gset
INSERT INTO cms_drafts (entity_type, entity_id, data) VALUES ('homepage_banners', '44444444-0000-0000-0000-000000000001', '{"overlay":{"opacity":55},"content":{"heading":"Admissions open"},"sort_order":2}');
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT count(*) FROM homepage_banners) = 2 AND (SELECT overlay FROM homepage_banners WHERE name='Admissions') = '{}'::jsonb, 'visitors see published banners, not the draft change');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', :admin);
SELECT cms_reorder('homepage_banners', ARRAY['44444444-0000-0000-0000-000000000001'::uuid] || ARRAY(SELECT id FROM homepage_banners WHERE name <> 'Admissions'));
SELECT cms_publish('homepage_banners', '44444444-0000-0000-0000-000000000001') AS r \gset
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT name FROM homepage_banners ORDER BY sort_order LIMIT 1) = 'Admissions' AND (SELECT overlay->>'opacity' FROM homepage_banners WHERE name='Admissions') = '55', 'publishing applies grouped settings and keeps the dragged order');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', :buyer);
SELECT pg_temp.refused($$SELECT cms_reorder('homepage_banners', ARRAY[]::uuid[])$$, 'students cannot reorder banners');
RESET ROLE;

-- Test money is never income
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT admin_billing_summary() AS a \gset
RESET ROLE;
UPDATE payments SET is_test = true WHERE id = (SELECT id FROM payments WHERE status = 'completed' AND NOT is_test AND amount_paise > refunded_paise LIMIT 1) RETURNING amount_paise - refunded_paise AS moved \gset
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT pg_temp.ok((admin_billing_summary()->>'revenue_paise')::bigint = (:'a'::jsonb->>'revenue_paise')::bigint - :moved AND (admin_billing_summary()->>'test_paise')::bigint = (:'a'::jsonb->>'test_paise')::bigint + :moved, 'test payments are shown apart and never counted as income');
RESET ROLE;
