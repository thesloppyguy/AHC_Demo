-- CreateTable
CREATE TABLE "ahc_outbound_queue_control" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "consumptionPaused" BOOLEAN NOT NULL DEFAULT false,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ahc_outbound_queue_control_pkey" PRIMARY KEY ("id")
);

-- Seed singleton row
INSERT INTO "ahc_outbound_queue_control" ("id", "consumptionPaused", "updatedAt")
VALUES ('default', false, CURRENT_TIMESTAMP);
