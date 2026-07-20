-- Enterprise operations: approvals, outbox, AI, org settings, notification/audit extensions

-- Enums
CREATE TYPE "ApprovalEntityType" AS ENUM ('ORDER');
CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "ApprovalDecisionType" AS ENUM ('APPROVED', 'REJECTED');
CREATE TYPE "AiMessageRole" AS ENUM ('USER', 'ASSISTANT', 'SYSTEM');

-- Reconcile InventoryMovementType: remove unused ORDER value if present by recreating is too risky;
-- ensure RESERVE/RELEASE/FULFILL exist (idempotent via DO block)
DO $$ BEGIN
  ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'RESERVE';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'RELEASE';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'FULFILL';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Organization settings
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Asia/Bangkok';
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'THB';

-- Notification extensions
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP(3);
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "metadata" JSONB;
CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "notifications_org_user_dedupe_key"
  ON "notifications"("organization_id", "user_id", "dedupe_key")
  WHERE "dedupe_key" IS NOT NULL;

-- Audit log extensions
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "correlation_id" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "request_id" TEXT;
CREATE INDEX IF NOT EXISTS "audit_logs_organization_id_action_idx" ON "audit_logs"("organization_id", "action");

-- Approval workflows
CREATE TABLE "approval_workflows" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "entity_type" "ApprovalEntityType" NOT NULL,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "approval_workflows_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_workflows_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "approval_workflows_organization_id_idx" ON "approval_workflows"("organization_id");
CREATE INDEX "approval_workflows_organization_id_entity_type_is_active_idx"
  ON "approval_workflows"("organization_id", "entity_type", "is_active");

CREATE TABLE "approval_steps" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "workflow_id" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "required_role" "Role" NOT NULL,
  "minimum_approvals" INTEGER NOT NULL DEFAULT 1,
  "conditions" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "approval_steps_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_steps_workflow_id_fkey"
    FOREIGN KEY ("workflow_id") REFERENCES "approval_workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "approval_steps_workflow_id_sequence_key" ON "approval_steps"("workflow_id", "sequence");
CREATE INDEX "approval_steps_organization_id_idx" ON "approval_steps"("organization_id");
CREATE INDEX "approval_steps_workflow_id_idx" ON "approval_steps"("workflow_id");

CREATE TABLE "approval_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "workflow_id" UUID NOT NULL,
  "workflow_version" INTEGER NOT NULL,
  "entity_type" "ApprovalEntityType" NOT NULL,
  "entity_id" UUID NOT NULL,
  "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
  "current_step_id" UUID,
  "current_sequence" INTEGER NOT NULL DEFAULT 1,
  "requested_by_id" UUID NOT NULL,
  "finalized_by_id" UUID,
  "finalized_at" TIMESTAMP(3),
  "comment" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_requests_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_requests_workflow_id_fkey"
    FOREIGN KEY ("workflow_id") REFERENCES "approval_workflows"("id") ON UPDATE CASCADE,
  CONSTRAINT "approval_requests_requested_by_id_fkey"
    FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON UPDATE CASCADE,
  CONSTRAINT "approval_requests_finalized_by_id_fkey"
    FOREIGN KEY ("finalized_by_id") REFERENCES "users"("id") ON UPDATE CASCADE
);

CREATE INDEX "approval_requests_organization_id_idx" ON "approval_requests"("organization_id");
CREATE INDEX "approval_requests_organization_id_status_idx" ON "approval_requests"("organization_id", "status");
CREATE INDEX "approval_requests_organization_id_entity_type_entity_id_idx"
  ON "approval_requests"("organization_id", "entity_type", "entity_id");
CREATE INDEX "approval_requests_requested_by_id_idx" ON "approval_requests"("requested_by_id");
CREATE UNIQUE INDEX "approval_requests_active_entity_unique"
  ON "approval_requests"("organization_id", "entity_type", "entity_id")
  WHERE "status" = 'PENDING';

CREATE TABLE "approval_decisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "step_id" UUID NOT NULL,
  "decided_by_id" UUID NOT NULL,
  "decision" "ApprovalDecisionType" NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "approval_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "approval_decisions_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "approval_decisions_step_id_fkey"
    FOREIGN KEY ("step_id") REFERENCES "approval_steps"("id") ON UPDATE CASCADE,
  CONSTRAINT "approval_decisions_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "approval_decisions_request_id_step_id_decided_by_id_key"
  ON "approval_decisions"("request_id", "step_id", "decided_by_id");
CREATE INDEX "approval_decisions_organization_id_idx" ON "approval_decisions"("organization_id");
CREATE INDEX "approval_decisions_request_id_idx" ON "approval_decisions"("request_id");

-- Outbox
CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "event_type" TEXT NOT NULL,
  "event_version" INTEGER NOT NULL DEFAULT 1,
  "aggregate_type" TEXT NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "payload" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outbox_events_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "outbox_events_organization_id_idx" ON "outbox_events"("organization_id");
CREATE INDEX "outbox_events_processed_at_available_at_idx" ON "outbox_events"("processed_at", "available_at");
CREATE INDEX "outbox_events_aggregate_type_aggregate_id_idx" ON "outbox_events"("aggregate_type", "aggregate_id");

-- AI
CREATE TABLE "ai_conversations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "title" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_conversations_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ai_conversations_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ai_conversations_organization_id_idx" ON "ai_conversations"("organization_id");
CREATE INDEX "ai_conversations_user_id_updated_at_idx" ON "ai_conversations"("user_id", "updated_at");

CREATE TABLE "ai_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "conversation_id" UUID NOT NULL,
  "user_id" UUID,
  "role" "AiMessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "intent" TEXT,
  "context" JSONB,
  "provenance" JSONB,
  "provider" TEXT,
  "model" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_messages_conversation_id_fkey"
    FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ai_messages_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "ai_messages_organization_id_idx" ON "ai_messages"("organization_id");
CREATE INDEX "ai_messages_conversation_id_created_at_idx" ON "ai_messages"("conversation_id", "created_at");

-- RLS
ALTER TABLE approval_workflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_approval_workflows ON approval_workflows
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE approval_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_approval_steps ON approval_steps
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_approval_requests ON approval_requests
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE approval_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_approval_decisions ON approval_decisions
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE outbox_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_outbox_events ON outbox_events
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_ai_conversations ON ai_conversations
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_ai_messages ON ai_messages
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);
