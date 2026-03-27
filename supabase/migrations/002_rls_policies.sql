-- Migration 002: RLS Policies

ALTER TABLE bbp_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_pricing_multipliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_submission_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_resale_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE bbp_resale_orders ENABLE ROW LEVEL SECURITY;

-- Pricing multipliers: public read
CREATE POLICY "Anyone can read pricing multipliers" ON bbp_pricing_multipliers
  FOR SELECT USING (active = true);

-- Resale inventory: public read for available items
CREATE POLICY "Anyone can read available resale inventory" ON bbp_resale_inventory
  FOR SELECT USING (available = true);

-- Submissions: clients see their own
CREATE POLICY "Client sees own submissions" ON bbp_submissions
  FOR SELECT USING (client_email = auth.jwt()->>'email');

-- Submission devices: clients see devices in their submissions
CREATE POLICY "Client sees own submission devices" ON bbp_submission_devices
  FOR SELECT USING (
    submission_id IN (
      SELECT id FROM bbp_submissions WHERE client_email = auth.jwt()->>'email'
    )
  );

-- Resale orders: customers see their own
CREATE POLICY "Customer sees own orders" ON bbp_resale_orders
  FOR SELECT USING (customer_email = auth.jwt()->>'email');

-- Clients: see own record
CREATE POLICY "Client sees own record" ON bbp_clients
  FOR SELECT USING (auth_user_id = auth.uid());
