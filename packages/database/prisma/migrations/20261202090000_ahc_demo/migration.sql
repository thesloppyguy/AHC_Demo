-- CreateTable
CREATE TABLE "public"."ahc_cycle" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "windowStart" DATE NOT NULL,
    "windowEnd" DATE NOT NULL,
    "demoDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_cycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_employee" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "gender" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "roleRiskCategory" TEXT NOT NULL,
    "employmentStatus" TEXT NOT NULL,
    "hireDate" DATE NOT NULL,
    "lastCheckupDate" DATE,
    "ic" TEXT NOT NULL,
    "businessUnit" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "hrbpName" TEXT NOT NULL,
    "isEligible" BOOLEAN NOT NULL,
    "eligibilityRule" TEXT NOT NULL,
    "isStatutory40Plus" BOOLEAN NOT NULL,
    "packageTier" TEXT,
    "deliveryMode" TEXT,
    "spouseName" TEXT,
    "spouseAge" INTEGER,
    "spouseEligible" BOOLEAN NOT NULL DEFAULT false,
    "completionStatus" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ahc_employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_slot" (
    "id" TEXT NOT NULL,
    "centerId" TEXT NOT NULL,
    "diagnosticPartner" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "slotDate" DATE NOT NULL,
    "slotStart" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "bookedCount" INTEGER NOT NULL DEFAULT 0,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ahc_slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_appointment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "slotId" TEXT,
    "deliveryMode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "bookedBy" TEXT NOT NULL,
    "appointmentDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_completion_event" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "provider" TEXT,
    "completedOn" DATE NOT NULL,
    "humanTouch" BOOLEAN NOT NULL DEFAULT false,
    "confidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_completion_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_escalation" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "ownerRole" TEXT NOT NULL,
    "triggeredOn" DATE NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "ahc_escalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_agent_message" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_agent_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_bill_document" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT,
    "provider" TEXT,
    "billDate" DATE,
    "patientName" TEXT,
    "amount" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_bill_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_camp_plan" (
    "id" TEXT NOT NULL,
    "siteName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "pendingHeadcount" INTEGER NOT NULL,
    "proposedCenter" TEXT,
    "proposedDate" DATE,
    "odDays" INTEGER NOT NULL DEFAULT 1,
    "rationale" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_camp_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_audit_log" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subject" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ahc_employee_employeeId_key" ON "public"."ahc_employee"("employeeId");

-- CreateIndex
CREATE INDEX "ahc_employee_isEligible_isStatutory40Plus_idx" ON "public"."ahc_employee"("isEligible", "isStatutory40Plus");

-- CreateIndex
CREATE INDEX "ahc_employee_ic_idx" ON "public"."ahc_employee"("ic");

-- CreateIndex
CREATE INDEX "ahc_slot_city_slotDate_idx" ON "public"."ahc_slot"("city", "slotDate");

-- CreateIndex
CREATE UNIQUE INDEX "ahc_slot_centerId_slotDate_slotStart_key" ON "public"."ahc_slot"("centerId", "slotDate", "slotStart");

-- CreateIndex
CREATE INDEX "ahc_appointment_employeeId_idx" ON "public"."ahc_appointment"("employeeId");

-- CreateIndex
CREATE INDEX "ahc_completion_event_employeeId_idx" ON "public"."ahc_completion_event"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "ahc_escalation_employeeId_level_key" ON "public"."ahc_escalation"("employeeId", "level");

-- CreateIndex
CREATE INDEX "ahc_agent_message_employeeId_idx" ON "public"."ahc_agent_message"("employeeId");

-- CreateIndex
CREATE INDEX "ahc_audit_log_createdAt_idx" ON "public"."ahc_audit_log"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."ahc_appointment" ADD CONSTRAINT "ahc_appointment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_appointment" ADD CONSTRAINT "ahc_appointment_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "public"."ahc_slot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_completion_event" ADD CONSTRAINT "ahc_completion_event_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_escalation" ADD CONSTRAINT "ahc_escalation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_agent_message" ADD CONSTRAINT "ahc_agent_message_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_bill_document" ADD CONSTRAINT "ahc_bill_document_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

