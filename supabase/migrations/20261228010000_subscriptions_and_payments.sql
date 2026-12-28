-- =====================================================================
-- Course-wise subscriptions, Razorpay payments, invoices and audit log.
-- Apply after 20261228000000_homepage_banners.sql. Additive and idempotent.
--
-- Rules enforced HERE, not in the browser:
--   * One subscription per student per course. Access = enrollment AND, for
--     subscription enrollments, a live end date (plus the grace period). It is
--     checked on every read, so a late scheduled job never gives free access.
--   * Only fulfil_payment() (called by the server after Razorpay's signature or
--     API confirms the money) and admin_manage_subscription() (audited, reason
--     required) can change a subscription. Nobody can write the tables directly.
--   * Existing enrollments keep working: they stay 'manual' (no expiry) until an
--     admin or a purchase changes them.
-- =====================================================================

-- 1. Purchasable plans: the existing pricing_plans, now able to sell.
ALTER TABLE public.pricing_plans ADD COLUMN IF NOT EXISTS is_purchasable boolean NOT NULL DEFAULT false;
ALTER TABLE public.pricing_plans ADD COLUMN IF NOT EXISTS duration_days integer CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 3650);
ALTER TABLE public.pricing_plans DROP CONSTRAINT IF EXISTS pricing_plans_billing_period_check;
ALTER TABLE public.pricing_plans ADD CONSTRAINT pricing_plans_billing_period_check
  CHECK (billing_period IN ('month','quarter','half_year','year','custom','course','one_time'));

-- 2. Settings the admin can change without a deployment
CREATE TABLE IF NOT EXISTS public.billing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  grace_days integer NOT NULL DEFAULT 0 CHECK (grace_days BETWEEN 0 AND 60),
  max_streams integer NOT NULL DEFAULT 2 CHECK (max_streams BETWEEN 1 AND 10),
  business_name text NOT NULL DEFAULT '',
  business_address text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  invoice_prefix text NOT NULL DEFAULT 'INV' CHECK (invoice_prefix ~ '^[A-Z0-9-]{1,10}$'),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
INSERT INTO public.billing_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

-- 3. Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  plan_id uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  source text NOT NULL DEFAULT 'payment' CHECK (source IN ('payment','admin')),
  starts_at timestamptz NOT NULL DEFAULT NOW(),
  ends_at timestamptz NOT NULL,
  -- Renewal reminders are on by default; switching them off never shortens paid access.
  auto_renew boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, course_id),
  CHECK (ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS subscriptions_ends_idx ON public.subscriptions (ends_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS subscriptions_course_idx ON public.subscriptions (course_id);
DROP TRIGGER IF EXISTS subscriptions_set_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_set_updated_at BEFORE UPDATE ON public.subscriptions FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS access_mode text NOT NULL DEFAULT 'manual' CHECK (access_mode IN ('manual','subscription'));

-- 4. Payments (existing table, extended)
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS provider_order_id text;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS amount_paise bigint CHECK (amount_paise IS NULL OR amount_paise > 0);
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS plan_snapshot jsonb;      -- name and duration at the time of purchase
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS period_start timestamptz;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS period_end timestamptz;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS failure_reason text;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS refunded_paise bigint NOT NULL DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS completed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS payments_order_uidx ON public.payments (provider, provider_order_id) WHERE provider_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_student_idx ON public.payments (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_pending_idx ON public.payments (created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  refund_id text PRIMARY KEY,
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_refunds_payment_idx ON public.payment_refunds (payment_id);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  event_id text PRIMARY KEY,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT NOW(),
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 1,
  error text
);

CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq;
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  payment_id uuid NOT NULL UNIQUE REFERENCES public.payments(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  details jsonb NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS invoices_student_idx ON public.invoices (student_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  reason text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON public.audit_logs (created_at DESC);

-- One row per reminder sent, so repeated or overlapping jobs cannot send it twice.
CREATE TABLE IF NOT EXISTS public.notification_dispatches (
  dedupe_key text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

-- 5. Access rules -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_course_access(p_student uuid, p_course uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.student_id = p_student AND e.course_id = p_course AND e.is_active
      AND (e.access_mode = 'manual' OR EXISTS (
        SELECT 1 FROM public.subscriptions s, public.billing_settings b
        WHERE s.student_id = e.student_id AND s.course_id = e.course_id
          AND s.status = 'active' AND NOW() < s.ends_at + make_interval(days => b.grace_days)))
  );
$$;
-- Not callable from the browser: it would let anyone ask about another student.
REVOKE ALL ON FUNCTION public.has_course_access(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_course_access(uuid, uuid) TO service_role;

-- Every existing policy goes through these two helpers, so expiry applies to lessons,
-- recordings, live classes, materials, tests, assignments and files at once.
CREATE OR REPLACE FUNCTION public.enrolled_in_course(p_course uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_course_access(auth.uid(), p_course);
$$;
CREATE OR REPLACE FUNCTION public.in_batch(p_batch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.batch_id = p_batch AND e.student_id = auth.uid() AND e.is_active
      AND public.has_course_access(e.student_id, e.course_id)
  );
$$;

-- 6. Price and duration, worked out by the database ----------------------
CREATE OR REPLACE FUNCTION public.plan_quote(p_plan uuid)
RETURNS TABLE (plan_id uuid, course_id uuid, name text, course_title text, amount_paise bigint, currency text, months integer, days integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH p AS (
    SELECT p.*, c.title AS ctitle,
      (p.discount_value > 0 AND (p.discount_starts_on IS NULL OR p.discount_starts_on <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date)
        AND (p.discount_ends_on IS NULL OR p.discount_ends_on >= (NOW() AT TIME ZONE 'Asia/Kolkata')::date)) AS live
    FROM public.pricing_plans p JOIN public.courses c ON c.id = p.course_id
    WHERE p.id = p_plan AND p.status = 'published' AND p.is_purchasable AND c.status = 'published'
  )
  SELECT p.id, p.course_id, p.name, p.ctitle,
    (100 * CASE
      WHEN p.live AND p.discount_type = 'percent' THEN round(p.price * (1 - p.discount_value / 100))
      WHEN p.live AND p.discount_type = 'amount' THEN GREATEST(p.price - p.discount_value, 0)
      ELSE p.price END)::bigint,
    p.currency,
    CASE p.billing_period WHEN 'month' THEN 1 WHEN 'quarter' THEN 3 WHEN 'half_year' THEN 6 WHEN 'year' THEN 12 ELSE 0 END,
    CASE WHEN p.billing_period IN ('custom','course','one_time') THEN COALESCE(p.duration_days, 0) ELSE 0 END
  FROM p;
$$;
REVOKE ALL ON FUNCTION public.plan_quote(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_quote(uuid) TO service_role;

-- 7. Turning a confirmed payment into access. Safe to call any number of times, in any order.
CREATE OR REPLACE FUNCTION public.fulfil_payment(p_order_id text, p_payment_id text, p_amount_paise bigint, p_currency text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pay public.payments%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_from timestamptz;
  v_to timestamptz;
  v_course text;
  v_student public.profiles%ROWTYPE;
  v_set public.billing_settings%ROWTYPE;
  v_number text;
BEGIN
  SELECT * INTO v_pay FROM public.payments WHERE provider = 'razorpay' AND provider_order_id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown order' USING ERRCODE = 'P0002'; END IF;
  -- Duplicate webhook, or the webhook arriving after the browser callback.
  IF v_pay.status IN ('completed','refunded') THEN
    RETURN jsonb_build_object('status', v_pay.status, 'already', true, 'subscription_id', v_pay.subscription_id);
  END IF;
  IF v_pay.amount_paise IS DISTINCT FROM p_amount_paise OR upper(v_pay.currency) <> upper(p_currency) THEN
    RAISE EXCEPTION 'Amount mismatch for order %', p_order_id USING ERRCODE = '22023';
  END IF;

  -- Lock (or create) this course's subscription only, so other courses are never touched.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_pay.student_id::text || v_pay.course_id::text, 0));
  SELECT * INTO v_sub FROM public.subscriptions WHERE student_id = v_pay.student_id AND course_id = v_pay.course_id FOR UPDATE;
  -- Renewing early adds to the remaining time; renewing late starts today.
  v_from := CASE WHEN v_sub.id IS NOT NULL AND v_sub.status <> 'revoked' THEN GREATEST(NOW(), v_sub.ends_at) ELSE NOW() END;
  v_to := v_from + make_interval(months => COALESCE((v_pay.plan_snapshot->>'months')::int, 0), days => COALESCE((v_pay.plan_snapshot->>'days')::int, 0));
  IF v_to <= v_from THEN RAISE EXCEPTION 'Plan has no duration' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.subscriptions (student_id, course_id, plan_id, status, source, starts_at, ends_at)
  VALUES (v_pay.student_id, v_pay.course_id, v_pay.plan_id, 'active', 'payment', v_from, v_to)
  ON CONFLICT (student_id, course_id) DO UPDATE SET
    plan_id = EXCLUDED.plan_id, ends_at = EXCLUDED.ends_at, source = 'payment',
    starts_at = CASE WHEN public.subscriptions.status = 'revoked' OR public.subscriptions.ends_at < NOW() THEN EXCLUDED.starts_at ELSE public.subscriptions.starts_at END,
    -- A suspension is an admin decision; paying does not lift it.
    status = CASE WHEN public.subscriptions.status = 'suspended' THEN 'suspended' ELSE 'active' END
  RETURNING * INTO v_sub;

  -- An existing manual enrollment keeps its open-ended access.
  INSERT INTO public.course_enrollments (student_id, course_id, is_active, access_mode)
  VALUES (v_pay.student_id, v_pay.course_id, true, 'subscription')
  ON CONFLICT (student_id, course_id) DO UPDATE SET
    access_mode = CASE WHEN public.course_enrollments.is_active THEN public.course_enrollments.access_mode ELSE 'subscription' END,
    is_active = true;

  UPDATE public.payments SET status = 'completed', transaction_id = p_payment_id, subscription_id = v_sub.id, failure_reason = NULL,
    period_start = v_from, period_end = v_to, completed_at = NOW() WHERE id = v_pay.id;

  SELECT title INTO v_course FROM public.courses WHERE id = v_pay.course_id;
  SELECT * INTO v_student FROM public.profiles WHERE id = v_pay.student_id;
  SELECT * INTO v_set FROM public.billing_settings;
  v_number := v_set.invoice_prefix || '-' || to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.invoice_number_seq')::text, 5, '0');
  INSERT INTO public.invoices (invoice_number, payment_id, student_id, amount_paise, currency, details)
  VALUES (v_number, v_pay.id, v_pay.student_id, v_pay.amount_paise, v_pay.currency, jsonb_build_object(
    'student_name', v_student.full_name, 'student_email', v_student.email, 'course', v_course, 'plan', v_pay.plan_snapshot->>'name',
    'period_start', v_from, 'period_end', v_to, 'payment_reference', p_payment_id,
    'business_name', v_set.business_name, 'business_address', v_set.business_address, 'gstin', v_set.gstin));

  INSERT INTO public.notifications (user_id, title, message, type, action_url)
  VALUES (v_pay.student_id, 'Payment received', format('%s is active until %s.', v_course, to_char(v_to AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon YYYY')), 'payment', '/dashboard/subscriptions');
  INSERT INTO public.audit_logs (action, entity_type, entity_id, data)
  VALUES ('subscription.paid', 'subscription', v_sub.id::text, jsonb_build_object('payment', v_pay.id, 'from', v_from, 'to', v_to));
  RETURN jsonb_build_object('status', 'completed', 'already', false, 'subscription_id', v_sub.id, 'ends_at', v_to, 'invoice', v_number);
END;
$$;

-- A failed attempt never changes access, and never overrides a payment that succeeded.
CREATE OR REPLACE FUNCTION public.fail_payment(p_order_id text, p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pay public.payments%ROWTYPE;
BEGIN
  UPDATE public.payments SET status = 'failed', failure_reason = left(p_reason, 300)
  WHERE provider = 'razorpay' AND provider_order_id = p_order_id AND status = 'pending' RETURNING * INTO v_pay;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, action_url)
  VALUES (v_pay.student_id, 'Payment did not go through', 'You have not been given or lost any access. If money left your account, the bank normally returns it within a few working days.', 'payment', '/dashboard/subscriptions');
  RETURN true;
END;
$$;

-- Records a refund made in Razorpay. A full refund takes back the time that payment bought.
CREATE OR REPLACE FUNCTION public.refund_payment(p_payment_id text, p_refund_id text, p_amount_paise bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pay public.payments%ROWTYPE;
  v_total bigint;
  v_new int;
BEGIN
  SELECT * INTO v_pay FROM public.payments WHERE provider = 'razorpay' AND transaction_id = p_payment_id FOR UPDATE;
  -- Refund event delivered before the capture event: raise, so the webhook is retried later.
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment % not recorded yet', p_payment_id USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.payment_refunds (refund_id, payment_id, amount_paise) VALUES (p_refund_id, v_pay.id, p_amount_paise) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new = 0 THEN RETURN jsonb_build_object('already', true); END IF;
  SELECT SUM(amount_paise) INTO v_total FROM public.payment_refunds WHERE payment_id = v_pay.id;
  UPDATE public.payments SET refunded_paise = v_total, status = CASE WHEN v_total >= amount_paise THEN 'refunded'::public.payment_status ELSE status END WHERE id = v_pay.id;
  IF v_total >= v_pay.amount_paise AND v_pay.status = 'completed' AND v_pay.subscription_id IS NOT NULL THEN
    UPDATE public.subscriptions SET ends_at = GREATEST(starts_at, ends_at - (v_pay.period_end - v_pay.period_start)) WHERE id = v_pay.subscription_id;
  END IF;
  INSERT INTO public.audit_logs (action, entity_type, entity_id, data)
  VALUES ('payment.refunded', 'payment', v_pay.id::text, jsonb_build_object('refund', p_refund_id, 'amount_paise', p_amount_paise, 'total_paise', v_total));
  INSERT INTO public.notifications (user_id, title, message, type, action_url)
  VALUES (v_pay.student_id, 'Refund recorded', format('A refund of Rs %s has been recorded.', to_char(p_amount_paise / 100.0, 'FM999999990.00')), 'payment', '/dashboard/subscriptions');
  RETURN jsonb_build_object('already', false, 'total_paise', v_total);
END;
$$;
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['fulfil_payment(text,text,bigint,text)','fail_payment(text,text)','refund_payment(text,text,bigint)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role';
  END LOOP;
END $$;

-- 8. Admin actions: grant, extend, suspend, resume, revoke. A reason is always recorded.
CREATE OR REPLACE FUNCTION public.admin_manage_subscription(p_student uuid, p_course uuid, p_action text, p_days integer, p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_before jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only administrators can change subscriptions' USING ERRCODE = '42501'; END IF;
  IF char_length(trim(COALESCE(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Please give a reason (at least 5 characters)' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_student AND role = 'student') THEN RAISE EXCEPTION 'Student not found' USING ERRCODE = 'P0002'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_student::text || p_course::text, 0));
  SELECT * INTO v_sub FROM public.subscriptions WHERE student_id = p_student AND course_id = p_course FOR UPDATE;
  v_before := to_jsonb(v_sub);

  IF p_action IN ('grant','extend') THEN
    IF p_days IS NULL OR p_days NOT BETWEEN 1 AND 3650 THEN RAISE EXCEPTION 'Enter between 1 and 3650 days' USING ERRCODE = '22023'; END IF;
    INSERT INTO public.subscriptions (student_id, course_id, status, source, starts_at, ends_at)
    VALUES (p_student, p_course, 'active', 'admin', NOW(), NOW() + make_interval(days => p_days))
    ON CONFLICT (student_id, course_id) DO UPDATE SET
      ends_at = GREATEST(CASE WHEN public.subscriptions.status = 'revoked' THEN NOW() ELSE public.subscriptions.ends_at END, NOW()) + make_interval(days => p_days),
      status = 'active'
    RETURNING * INTO v_sub;
    INSERT INTO public.course_enrollments (student_id, course_id, is_active, access_mode) VALUES (p_student, p_course, true, 'subscription')
    ON CONFLICT (student_id, course_id) DO UPDATE SET is_active = true, access_mode = 'subscription';
  ELSIF p_action IN ('suspend','resume','revoke') THEN
    IF v_sub.id IS NULL THEN RAISE EXCEPTION 'This student has no subscription for the course' USING ERRCODE = 'P0002'; END IF;
    UPDATE public.subscriptions SET status = CASE p_action WHEN 'suspend' THEN 'suspended' WHEN 'resume' THEN 'active' ELSE 'revoked' END WHERE id = v_sub.id RETURNING * INTO v_sub;
    -- Make the decision effective even if the student also had an open-ended manual enrollment.
    UPDATE public.course_enrollments SET access_mode = 'subscription' WHERE student_id = p_student AND course_id = p_course;
  ELSE
    RAISE EXCEPTION 'Unknown action: %', p_action USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, reason, data)
  VALUES (auth.uid(), 'subscription.' || p_action, 'subscription', v_sub.id::text, trim(p_reason), jsonb_build_object('days', p_days, 'before', v_before, 'after', to_jsonb(v_sub)));
  RETURN v_sub.id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_manage_subscription(uuid, uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_subscription(uuid, uuid, text, integer, text) TO authenticated;

-- The one thing a student may change on a subscription.
CREATE OR REPLACE FUNCTION public.set_auto_renew(p_subscription uuid, p_on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.subscriptions SET auto_renew = p_on WHERE id = p_subscription AND student_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Subscription not found' USING ERRCODE = 'P0002'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_auto_renew(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_auto_renew(uuid, boolean) TO authenticated;

-- 9. Daily job: reminders 7, 3 and 1 day before the end, and a notice on expiry.
CREATE OR REPLACE FUNCTION public.run_daily_maintenance()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
  v_sent int := 0;
  v_n int;
BEGIN
  FOR r IN
    SELECT s.id, s.student_id, s.ends_at, c.title, d.days
    FROM public.subscriptions s JOIN public.courses c ON c.id = s.course_id
    CROSS JOIN LATERAL (SELECT CASE WHEN s.ends_at <= NOW() THEN 0 WHEN s.ends_at <= NOW() + interval '1 day' THEN 1 WHEN s.ends_at <= NOW() + interval '3 days' THEN 3 ELSE 7 END AS days) d
    WHERE s.status = 'active' AND s.ends_at <= NOW() + interval '7 days' AND s.ends_at > NOW() - interval '3 days' AND (s.auto_renew OR d.days = 0)
  LOOP
    INSERT INTO public.notification_dispatches (dedupe_key, user_id) VALUES (format('sub:%s:%s:%s', r.id, r.ends_at::date, r.days), r.student_id) ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n = 1 THEN
      INSERT INTO public.notifications (user_id, title, message, type, action_url) VALUES (r.student_id,
        CASE WHEN r.days = 0 THEN 'Subscription ended' ELSE 'Subscription ending soon' END,
        format('%s %s %s. Renew to keep your classes, recordings and notes.', r.title, CASE WHEN r.days = 0 THEN 'ended on' ELSE 'ends on' END, to_char(r.ends_at AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon YYYY')),
        'subscription', '/dashboard/subscriptions');
      v_sent := v_sent + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('reminders', v_sent);
END;
$$;
REVOKE ALL ON FUNCTION public.run_daily_maintenance() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_daily_maintenance() TO service_role;

-- 10. Dashboard figures (admins only)
CREATE OR REPLACE FUNCTION public.admin_billing_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrators only' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'active', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at > NOW()),
    'expired', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at <= NOW()),
    'ending_7d', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at BETWEEN NOW() AND NOW() + interval '7 days'),
    'revenue_paise', (SELECT COALESCE(SUM(amount_paise - refunded_paise), 0) FROM payments WHERE status IN ('completed','refunded') AND provider = 'razorpay'),
    'revenue_30d_paise', (SELECT COALESCE(SUM(amount_paise - refunded_paise), 0) FROM payments WHERE status IN ('completed','refunded') AND provider = 'razorpay' AND completed_at > NOW() - interval '30 days'),
    'failed_30d', (SELECT count(*) FROM payments WHERE status = 'failed' AND created_at > NOW() - interval '30 days'),
    'upcoming_classes', (SELECT count(*) FROM live_classes WHERE status = 'upcoming' AND scheduled_at > NOW()));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_billing_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_billing_summary() TO authenticated;

-- 11. Row Level Security: read your own, admins read all, nobody writes directly.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['billing_settings','subscriptions','payment_refunds','payment_webhook_events','invoices','audit_logs','notification_dispatches'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admins read" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Admins read" ON public.%I FOR SELECT TO authenticated USING (public.is_admin())', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Students read own subscriptions" ON public.subscriptions;
CREATE POLICY "Students read own subscriptions" ON public.subscriptions FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "Students read own invoices" ON public.invoices;
CREATE POLICY "Students read own invoices" ON public.invoices FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "Admins change billing settings" ON public.billing_settings;
CREATE POLICY "Admins change billing settings" ON public.billing_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
-- Online payments are evidence: even admins cannot edit them by hand. Manual fees stay in fee_records.
DROP POLICY IF EXISTS "Admins manage payments" ON public.payments;
DROP POLICY IF EXISTS "Admins read payments" ON public.payments;
CREATE POLICY "Admins read payments" ON public.payments FOR SELECT TO authenticated USING (public.is_admin());
-- A student who lost access must still see the course and enrollment they can renew.
DROP POLICY IF EXISTS "Subscribers read their courses" ON public.courses;
CREATE POLICY "Subscribers read their courses" ON public.courses FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.course_id = courses.id AND s.student_id = auth.uid()));
