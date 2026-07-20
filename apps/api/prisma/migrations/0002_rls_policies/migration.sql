-- Enable Row Level Security on all tenant-scoped tables
-- Policies use app.current_org_id session setting set by the API per request

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventories ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

-- Force RLS for table owner as well (defense in depth)
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
ALTER TABLE customers FORCE ROW LEVEL SECURITY;
ALTER TABLE customer_notes FORCE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
ALTER TABLE inventories FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE attachments FORCE ROW LEVEL SECURITY;

-- Helper: org isolation policy template
CREATE POLICY tenant_isolation_users ON users
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_invitations ON invitations
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_branches ON branches
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_customers ON customers
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_customer_notes ON customer_notes
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_categories ON categories
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_products ON products
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_inventories ON inventories
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_inventory_movements ON inventory_movements
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_orders ON orders
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_notifications ON notifications
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_audit_logs ON audit_logs
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

CREATE POLICY tenant_isolation_attachments ON attachments
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

-- Bypass policy when app.current_org_id is unset (migrations, seed, admin ops).
-- Application always sets the GUC inside authenticated request transactions.
CREATE POLICY bypass_when_unset_users ON users
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_invitations ON invitations
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_branches ON branches
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_customers ON customers
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_customer_notes ON customer_notes
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_categories ON categories
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_products ON products
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_inventories ON inventories
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_inventory_movements ON inventory_movements
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_orders ON orders
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_notifications ON notifications
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_audit_logs ON audit_logs
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);

CREATE POLICY bypass_when_unset_attachments ON attachments
  USING (NULLIF(current_setting('app.current_org_id', true), '') IS NULL);
