-- Recreate tables that lived only via db push after the employee-master cutover.

-- AlterTable
ALTER TABLE "ahc_appointment" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateIndex (appointment)
CREATE INDEX IF NOT EXISTS "ahc_appointment_psno_idx" ON "ahc_appointment"("psno");
CREATE UNIQUE INDEX IF NOT EXISTS "ahc_appointment_psno_ahcDoneOn_ahcDoneFor_key"
  ON "ahc_appointment"("psno", "ahcDoneOn", "ahcDoneFor");

-- CreateTable
CREATE TABLE IF NOT EXISTS "ahc_voice_status" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "booked" BOOLEAN,
    "bookingDate" DATE,
    "bookingProvider" TEXT,
    "completed" BOOLEAN,
    "completionDate" DATE,
    "completionProvider" TEXT,
    "pendingActions" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ahc_voice_status_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ahc_voice_status_employeeId_key"
  ON "ahc_voice_status"("employeeId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ahc_voice_status_employeeId_fkey'
  ) THEN
    ALTER TABLE "ahc_voice_status"
      ADD CONSTRAINT "ahc_voice_status_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "ahc_employee"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "ahc_audit_log" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subject" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ahc_audit_log_createdAt_idx" ON "ahc_audit_log"("createdAt");
CREATE INDEX IF NOT EXISTS "ahc_audit_log_action_idx" ON "ahc_audit_log"("action");

-- CreateTable
CREATE TABLE IF NOT EXISTS "ahc_outbound_queue_item" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "phoneE164" TEXT NOT NULL,
    "eligibilityReason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "source" TEXT NOT NULL DEFAULT 'CAMPAIGN',
    "scheduledFor" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "bullJobId" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ahc_outbound_queue_item_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ahc_outbound_queue_item_status_scheduledFor_idx"
  ON "ahc_outbound_queue_item"("status", "scheduledFor");
CREATE INDEX IF NOT EXISTS "ahc_outbound_queue_item_employeeId_status_idx"
  ON "ahc_outbound_queue_item"("employeeId", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ahc_outbound_queue_item_employeeId_fkey'
  ) THEN
    ALTER TABLE "ahc_outbound_queue_item"
      ADD CONSTRAINT "ahc_outbound_queue_item_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "ahc_employee"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
