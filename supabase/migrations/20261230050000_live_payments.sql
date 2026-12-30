-- Real payments and Razorpay test payments must never be mixed up.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'is_test') THEN
    ALTER TABLE public.payments ADD COLUMN is_test boolean NOT NULL DEFAULT false;
    -- Live payments could not be switched on before this version, so every online payment so far was a test.
    UPDATE public.payments SET is_test = true WHERE provider = 'razorpay';
  END IF;
END $$;
COMMENT ON COLUMN public.payments.is_test IS 'Made with Razorpay test keys: no real money moved';

CREATE OR REPLACE FUNCTION public.admin_billing_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrators only' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'active', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at > NOW()),
    'expired', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at <= NOW()),
    'ending_7d', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_at BETWEEN NOW() AND NOW() + interval '7 days'),
    'revenue_paise', (SELECT COALESCE(SUM(amount_paise - refunded_paise), 0) FROM payments WHERE status IN ('completed','refunded') AND provider = 'razorpay' AND NOT is_test),
    'revenue_30d_paise', (SELECT COALESCE(SUM(amount_paise - refunded_paise), 0) FROM payments WHERE status IN ('completed','refunded') AND provider = 'razorpay' AND NOT is_test AND completed_at > NOW() - interval '30 days'),
    'test_paise', (SELECT COALESCE(SUM(amount_paise - refunded_paise), 0) FROM payments WHERE status IN ('completed','refunded') AND provider = 'razorpay' AND is_test),
    'failed_30d', (SELECT count(*) FROM payments WHERE status = 'failed' AND NOT is_test AND created_at > NOW() - interval '30 days'),
    'upcoming_classes', (SELECT count(*) FROM live_classes WHERE status = 'upcoming' AND scheduled_at > NOW()));
END;
$$;
