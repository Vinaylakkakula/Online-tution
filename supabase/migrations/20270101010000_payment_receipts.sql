-- Receipts by e-mail. The "Payment received" notice now points at its invoice, and the e-mail queue hands over the
-- invoice with it, so the e-mail is a full receipt.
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
  v_invoice uuid;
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
    'business_name', v_set.business_name, 'business_address', v_set.business_address, 'gstin', v_set.gstin))
  RETURNING id INTO v_invoice;

  INSERT INTO public.notifications (user_id, title, message, type, action_url)
  VALUES (v_pay.student_id, 'Payment received', format('%s is active until %s.', v_course, to_char(v_to AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon YYYY')), 'payment', '/dashboard/invoices/' || v_invoice);
  INSERT INTO public.audit_logs (action, entity_type, entity_id, data)
  VALUES ('subscription.paid', 'subscription', v_sub.id::text, jsonb_build_object('payment', v_pay.id, 'from', v_from, 'to', v_to));
  RETURN jsonb_build_object('status', 'completed', 'already', false, 'subscription_id', v_sub.id, 'ends_at', v_to, 'invoice', v_number);
END;
$$;

-- Replaces claim_emails, which had no receipt.
DROP FUNCTION IF EXISTS public.claim_emails(integer);
CREATE OR REPLACE FUNCTION public.claim_email_batch(p_limit integer)
RETURNS TABLE (id uuid, attempts integer, email text, full_name text, title text, message text, action_url text, receipt jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH c AS (
    UPDATE public.email_outbox o SET attempts = o.attempts + 1, next_attempt_at = NOW() + make_interval(mins => 10 * (o.attempts + 1) * (o.attempts + 1))
    -- A notice older than three days would only confuse, e.g. when e-mail is set up later.
    WHERE o.id IN (SELECT q.id FROM public.email_outbox q WHERE q.status = 'queued' AND q.next_attempt_at <= NOW() AND q.created_at > NOW() - interval '3 days'
      ORDER BY q.created_at LIMIT p_limit FOR UPDATE SKIP LOCKED)
    RETURNING o.id, o.attempts, o.notification_id)
  SELECT c.id, c.attempts, p.email, p.full_name, n.title, n.message, n.action_url,
    CASE WHEN i.id IS NOT NULL THEN i.details || jsonb_build_object('number', i.invoice_number, 'issued_at', i.issued_at, 'amount_paise', i.amount_paise, 'currency', i.currency, 'is_test', pay.is_test) END
  FROM c JOIN public.notifications n ON n.id = c.notification_id JOIN public.profiles p ON p.id = n.user_id
  LEFT JOIN public.invoices i ON n.type = 'payment' AND i.student_id = n.user_id AND n.action_url = '/dashboard/invoices/' || i.id
  LEFT JOIN public.payments pay ON pay.id = i.payment_id;
$$;
REVOKE ALL ON FUNCTION public.claim_email_batch(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_email_batch(integer) TO service_role;

-- Notices queued during testing, before e-mail was set up, are closed so that nobody receives them now.
UPDATE public.email_outbox SET status = 'failed' WHERE status = 'queued';
