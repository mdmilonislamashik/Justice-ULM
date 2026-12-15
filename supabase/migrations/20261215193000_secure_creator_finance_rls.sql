-- Protect private creator finance records.
-- Direct client roles must never access these tables; the Edge Function uses service_role
-- after validating the caller's JWT and authorization.
ALTER TABLE private.creator_ad_revenue_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.creator_wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.creator_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.creator_withdrawal_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  private.creator_ad_revenue_batches,
  private.creator_wallet_ledger,
  private.creator_payment_methods,
  private.creator_withdrawal_requests
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  private.creator_ad_revenue_batches,
  private.creator_wallet_ledger,
  private.creator_payment_methods,
  private.creator_withdrawal_requests
TO service_role;

COMMENT ON TABLE private.creator_ad_revenue_batches IS
  'Private creator finance data. Access through authorized service functions only.';
COMMENT ON TABLE private.creator_wallet_ledger IS
  'Private creator finance data. Access through authorized service functions only.';
COMMENT ON TABLE private.creator_payment_methods IS
  'Private creator payout details. Access through authorized service functions only.';
COMMENT ON TABLE private.creator_withdrawal_requests IS
  'Private creator payout requests. Access through authorized service functions only.';
