-- AlterTable
ALTER TABLE "public"."ahc_appointment" ADD COLUMN     "isCamp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reimbursementAmount" DOUBLE PRECISION,
ADD COLUMN     "reimbursementStatus" TEXT NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN     "slotStart" TEXT;

-- AlterTable
ALTER TABLE "public"."ahc_employee" ADD COLUMN     "address" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "locality" TEXT;

-- CreateTable
CREATE TABLE "public"."ahc_checkup" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "performedOn" DATE NOT NULL,
    "provider" TEXT NOT NULL,
    "packageTier" TEXT NOT NULL,
    "reportAvailable" BOOLEAN NOT NULL DEFAULT true,
    "reportConsentStatus" TEXT NOT NULL,
    "reimbursementStatus" TEXT NOT NULL,
    "reimbursementAmount" DOUBLE PRECISION,
    "reimbursementUpdatedOn" DATE,

    CONSTRAINT "ahc_checkup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_camp_request" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_camp_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ahc_checkup_employeeId_idx" ON "public"."ahc_checkup"("employeeId");

-- CreateIndex
CREATE INDEX "ahc_camp_request_city_locality_status_idx" ON "public"."ahc_camp_request"("city", "locality", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ahc_employee_email_key" ON "public"."ahc_employee"("email");

-- AddForeignKey
ALTER TABLE "public"."ahc_checkup" ADD CONSTRAINT "ahc_checkup_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_camp_request" ADD CONSTRAINT "ahc_camp_request_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."ahc_employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

