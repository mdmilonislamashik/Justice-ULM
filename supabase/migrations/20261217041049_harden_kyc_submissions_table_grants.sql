-- Restrict KYC table privileges to signed-in users only.
-- Row-level security policies continue to enforce owner/admin access.
REVOKE ALL PRIVILEGES ON TABLE public.kyc_submissions FROM anon;
REVOKE ALL PRIVILEGES ON TABLE public.kyc_submissions FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kyc_submissions TO authenticated;
