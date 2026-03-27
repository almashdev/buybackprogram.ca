-- Migration 003: Indexes

CREATE INDEX IF NOT EXISTS bbp_submissions_client_email_idx ON bbp_submissions(client_email);
CREATE INDEX IF NOT EXISTS bbp_submissions_status_idx ON bbp_submissions(status);
CREATE INDEX IF NOT EXISTS bbp_submission_devices_submission_id_idx ON bbp_submission_devices(submission_id);
CREATE INDEX IF NOT EXISTS bbp_resale_inventory_available_idx ON bbp_resale_inventory(available);
CREATE INDEX IF NOT EXISTS bbp_resale_inventory_device_type_idx ON bbp_resale_inventory(device_type);
CREATE INDEX IF NOT EXISTS bbp_resale_orders_customer_email_idx ON bbp_resale_orders(customer_email);
CREATE INDEX IF NOT EXISTS bbp_pricing_multipliers_device_idx ON bbp_pricing_multipliers(device_type, brand, model);
