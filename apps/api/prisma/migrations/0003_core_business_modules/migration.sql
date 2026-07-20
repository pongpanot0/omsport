-- AlterEnum
ALTER TYPE "InventoryMovementType" ADD VALUE 'RESERVE';
ALTER TYPE "InventoryMovementType" ADD VALUE 'RELEASE';
ALTER TYPE "InventoryMovementType" ADD VALUE 'FULFILL';

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('INDIVIDUAL', 'COMPANY');
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED');
CREATE TYPE "ProductStatus" AS ENUM ('ACTIVE', 'DRAFT', 'ARCHIVED');

-- AlterTable user_branches
ALTER TABLE "user_branches" ADD COLUMN "organization_id" UUID;
UPDATE "user_branches" ub
SET "organization_id" = u."organization_id"
FROM "users" u
WHERE ub."user_id" = u."id";
ALTER TABLE "user_branches" ALTER COLUMN "organization_id" SET NOT NULL;
CREATE INDEX "user_branches_organization_id_idx" ON "user_branches"("organization_id");

-- AlterTable customers
ALTER TABLE "customers" ADD COLUMN "customer_code" TEXT;
ALTER TABLE "customers" ADD COLUMN "company_name" TEXT;
ALTER TABLE "customers" ADD COLUMN "customer_type" "CustomerType" NOT NULL DEFAULT 'INDIVIDUAL';
ALTER TABLE "customers" ADD COLUMN "status" "CustomerStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "customers" ADD COLUMN "deleted_at" TIMESTAMP(3);

UPDATE "customers" c
SET "customer_code" = src.code
FROM (
  SELECT
    id,
    'CUS-' || LPAD(ROW_NUMBER() OVER (PARTITION BY organization_id ORDER BY created_at)::text, 5, '0') AS code
  FROM "customers"
) src
WHERE c.id = src.id
  AND c."customer_code" IS NULL;

ALTER TABLE "customers" ALTER COLUMN "customer_code" SET NOT NULL;
CREATE UNIQUE INDEX "customers_organization_id_customer_code_key" ON "customers"("organization_id", "customer_code");
CREATE INDEX "customers_organization_id_status_idx" ON "customers"("organization_id", "status");
CREATE INDEX "customers_organization_id_deleted_at_idx" ON "customers"("organization_id", "deleted_at");

-- AlterTable categories
ALTER TABLE "categories" ADD COLUMN "description" TEXT;
ALTER TABLE "categories" ADD COLUMN "deleted_at" TIMESTAMP(3);
CREATE INDEX "categories_organization_id_deleted_at_idx" ON "categories"("organization_id", "deleted_at");

-- AlterTable products
ALTER TABLE "products" ADD COLUMN "image_url" TEXT;
ALTER TABLE "products" ADD COLUMN "status" "ProductStatus" NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "products" ADD COLUMN "deleted_at" TIMESTAMP(3);
UPDATE "products" SET "status" = CASE WHEN "is_active" THEN 'ACTIVE'::"ProductStatus" ELSE 'ARCHIVED'::"ProductStatus" END;
ALTER TABLE "products" DROP COLUMN "is_active";
CREATE INDEX "products_organization_id_status_idx" ON "products"("organization_id", "status");
CREATE INDEX "products_organization_id_deleted_at_idx" ON "products"("organization_id", "deleted_at");

-- AlterTable product_images
ALTER TABLE "product_images" ADD COLUMN "organization_id" UUID;
UPDATE "product_images" pi
SET "organization_id" = p."organization_id"
FROM "products" p
WHERE pi."product_id" = p."id";
ALTER TABLE "product_images" ALTER COLUMN "organization_id" SET NOT NULL;
CREATE INDEX "product_images_organization_id_idx" ON "product_images"("organization_id");

-- AlterTable inventories
ALTER TABLE "inventories" ADD COLUMN "reserved_quantity" INTEGER NOT NULL DEFAULT 0;

-- AlterTable inventory_movements
ALTER TABLE "inventory_movements" ADD COLUMN "order_id" UUID;
ALTER TABLE "inventory_movements" ADD COLUMN "quantity_before" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "inventory_movements" ADD COLUMN "quantity_after" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "inventory_movements" ADD COLUMN "reserved_before" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "inventory_movements" ADD COLUMN "reserved_after" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "inventory_movements" ADD COLUMN "reason" TEXT;
CREATE INDEX "inventory_movements_order_id_idx" ON "inventory_movements"("order_id");
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable orders
ALTER TABLE "orders" ADD COLUMN "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'THB';
ALTER TABLE "orders" ADD COLUMN "rejected_by_id" UUID;
ALTER TABLE "orders" ADD COLUMN "rejected_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN "cancelled_at" TIMESTAMP(3);
-- Rename tax column data into tax_amount if needed (legacy `tax` becomes tax_amount)
UPDATE "orders" SET "tax_amount" = "tax" WHERE "tax_amount" = 0 AND "tax" <> 0;
ALTER TABLE "orders" DROP COLUMN "tax";
CREATE INDEX "orders_organization_id_created_at_idx" ON "orders"("organization_id", "created_at");
ALTER TABLE "orders" ADD CONSTRAINT "orders_rejected_by_id_fkey" FOREIGN KEY ("rejected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable order_items
ALTER TABLE "order_items" ADD COLUMN "organization_id" UUID;
ALTER TABLE "order_items" ADD COLUMN "sku_snapshot" TEXT;
ALTER TABLE "order_items" ADD COLUMN "name_snapshot" TEXT;
ALTER TABLE "order_items" ADD COLUMN "line_subtotal" DECIMAL(12,2);

UPDATE "order_items" oi
SET
  "organization_id" = o."organization_id",
  "sku_snapshot" = COALESCE(p."sku", 'UNKNOWN'),
  "name_snapshot" = COALESCE(p."name", 'Unknown product'),
  "line_subtotal" = oi."line_total"
FROM "orders" o, "products" p
WHERE oi."order_id" = o."id" AND oi."product_id" = p."id";

ALTER TABLE "order_items" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "order_items" ALTER COLUMN "sku_snapshot" SET NOT NULL;
ALTER TABLE "order_items" ALTER COLUMN "name_snapshot" SET NOT NULL;
ALTER TABLE "order_items" ALTER COLUMN "line_subtotal" SET NOT NULL;
ALTER TABLE "order_items" DROP COLUMN "line_total";
CREATE INDEX "order_items_organization_id_idx" ON "order_items"("organization_id");

-- AlterTable order_status_history
ALTER TABLE "order_status_history" ADD COLUMN "organization_id" UUID;
UPDATE "order_status_history" h
SET "organization_id" = o."organization_id"
FROM "orders" o
WHERE h."order_id" = o."id";
ALTER TABLE "order_status_history" ALTER COLUMN "organization_id" SET NOT NULL;
CREATE INDEX "order_status_history_organization_id_idx" ON "order_status_history"("organization_id");

-- CreateTable activity_logs
CREATE TABLE "activity_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "activity_logs_organization_id_idx" ON "activity_logs"("organization_id");
CREATE INDEX "activity_logs_organization_id_entity_type_entity_id_idx" ON "activity_logs"("organization_id", "entity_type", "entity_id");
CREATE INDEX "activity_logs_created_at_idx" ON "activity_logs"("created_at");

ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RLS: drop bypass policies (fail closed)
DROP POLICY IF EXISTS bypass_when_unset_users ON users;
DROP POLICY IF EXISTS bypass_when_unset_invitations ON invitations;
DROP POLICY IF EXISTS bypass_when_unset_branches ON branches;
DROP POLICY IF EXISTS bypass_when_unset_customers ON customers;
DROP POLICY IF EXISTS bypass_when_unset_customer_notes ON customer_notes;
DROP POLICY IF EXISTS bypass_when_unset_categories ON categories;
DROP POLICY IF EXISTS bypass_when_unset_products ON products;
DROP POLICY IF EXISTS bypass_when_unset_inventories ON inventories;
DROP POLICY IF EXISTS bypass_when_unset_inventory_movements ON inventory_movements;
DROP POLICY IF EXISTS bypass_when_unset_orders ON orders;
DROP POLICY IF EXISTS bypass_when_unset_notifications ON notifications;
DROP POLICY IF EXISTS bypass_when_unset_audit_logs ON audit_logs;
DROP POLICY IF EXISTS bypass_when_unset_attachments ON attachments;

-- RLS for newly tenant-scoped tables
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_product_images ON product_images
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_order_items ON order_items
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_order_status_history ON order_status_history
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE user_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_branches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_user_branches ON user_branches
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_activity_logs ON activity_logs
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

-- Auth helpers: allow login/refresh before tenant context exists (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION auth_find_users_by_email(p_email text, p_slug text DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  email text,
  password_hash text,
  first_name text,
  last_name text,
  role "Role",
  status "UserStatus",
  avatar_url text,
  last_login_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  org_id uuid,
  org_name text,
  org_slug text,
  org_plan "Plan"
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id,
    u.organization_id,
    u.email,
    u.password_hash,
    u.first_name,
    u.last_name,
    u.role,
    u.status,
    u.avatar_url,
    u.last_login_at,
    u.created_at,
    u.updated_at,
    o.id,
    o.name,
    o.slug,
    o.plan
  FROM users u
  JOIN organizations o ON o.id = u.organization_id
  WHERE u.email = lower(p_email)
    AND u.status = 'ACTIVE'
    AND (p_slug IS NULL OR o.slug = p_slug);
$$;

CREATE OR REPLACE FUNCTION auth_find_refresh_token(p_token_hash text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  token_hash text,
  expires_at timestamptz,
  revoked_at timestamptz,
  u_id uuid,
  u_email text,
  u_organization_id uuid,
  u_role "Role",
  u_status "UserStatus",
  u_first_name text,
  u_last_name text,
  u_avatar_url text,
  u_last_login_at timestamptz,
  u_created_at timestamptz,
  u_updated_at timestamptz,
  org_id uuid,
  org_name text,
  org_slug text,
  org_plan "Plan"
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    rt.id,
    rt.user_id,
    rt.token_hash,
    rt.expires_at,
    rt.revoked_at,
    u.id,
    u.email,
    u.organization_id,
    u.role,
    u.status,
    u.first_name,
    u.last_name,
    u.avatar_url,
    u.last_login_at,
    u.created_at,
    u.updated_at,
    o.id,
    o.name,
    o.slug,
    o.plan
  FROM refresh_tokens rt
  JOIN users u ON u.id = rt.user_id
  JOIN organizations o ON o.id = u.organization_id
  WHERE rt.token_hash = p_token_hash
    AND rt.revoked_at IS NULL
    AND rt.expires_at > now();
$$;

REVOKE ALL ON FUNCTION auth_find_users_by_email(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_find_refresh_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_users_by_email(text, text) TO bops;
GRANT EXECUTE ON FUNCTION auth_find_refresh_token(text) TO bops;
