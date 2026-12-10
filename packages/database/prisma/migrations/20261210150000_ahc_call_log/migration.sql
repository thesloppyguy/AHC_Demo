-- CreateTable
CREATE TABLE "ahc_call_log" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "employeeId" TEXT,
    "businessEmployeeId" TEXT,
    "employeeName" TEXT,
    "source" TEXT NOT NULL,
    "phoneE164" TEXT,
    "status" TEXT NOT NULL DEFAULT 'STARTED',
    "transcript" JSONB,
    "recordingKey" TEXT,
    "recordingBucket" TEXT,
    "egressId" TEXT,
    "recordingStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER,
    "createdBy" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ahc_call_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ahc_call_log_roomName_key" ON "ahc_call_log"("roomName");

-- CreateIndex
CREATE INDEX "ahc_call_log_businessEmployeeId_startedAt_idx" ON "ahc_call_log"("businessEmployeeId", "startedAt");

-- CreateIndex
CREATE INDEX "ahc_call_log_status_startedAt_idx" ON "ahc_call_log"("status", "startedAt");

-- CreateIndex
CREATE INDEX "ahc_call_log_source_startedAt_idx" ON "ahc_call_log"("source", "startedAt");

-- CreateIndex
CREATE INDEX "ahc_call_log_startedAt_idx" ON "ahc_call_log"("startedAt");

-- AddForeignKey
ALTER TABLE "ahc_call_log" ADD CONSTRAINT "ahc_call_log_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "ahc_employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
