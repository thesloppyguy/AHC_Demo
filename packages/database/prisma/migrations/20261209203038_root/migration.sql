/*
  Warnings:

  - You are about to drop the column `appointmentDate` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `bookedBy` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `createdAt` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `deliveryMode` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `doctorShareConsent` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `isCamp` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `paymentMode` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `provider` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `providerNetwork` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `reimbursementAmount` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `reimbursementStatus` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `slotId` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `slotStart` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `status` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `subject` on the `ahc_appointment` table. All the data in the column will be lost.
  - You are about to drop the column `address` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `age` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `city` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `completionStatus` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `deliveryMode` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `department` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `eligibilityRule` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `employmentStatus` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `fullName` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `hireDate` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `hrbpName` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `isEligible` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `isStatutory40Plus` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `lastCheckupDate` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `locality` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `location` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `packageTier` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `roleRiskCategory` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `spouseAge` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `spouseEligible` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the column `spouseName` on the `ahc_employee` table. All the data in the column will be lost.
  - You are about to drop the `ahc_agent_message` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_audit_log` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_bill_document` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_camp_plan` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_camp_request` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_checkup` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_claim_file` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_claim_note` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_completion_event` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_cycle` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_escalation` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ahc_slot` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `ahcDoneFor` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `ahcDoneOn` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `city` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hospitalName` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `icCode` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `jobCode` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `psno` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `source` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `staffName` to the `ahc_appointment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `baseLocation` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `baseLocationDescription` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `businessUnitDescription` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `dateOfBirth` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `dateOfHiring` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `grade` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hrmanagerId` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `icDescription` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `payGrade` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `phoneNumber` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sbg` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `sbgDescription` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.
  - Added the required column `username` to the `ahc_employee` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "public"."ahc_agent_message" DROP CONSTRAINT "ahc_agent_message_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_appointment" DROP CONSTRAINT "ahc_appointment_slotId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_bill_document" DROP CONSTRAINT "ahc_bill_document_checkupId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_bill_document" DROP CONSTRAINT "ahc_bill_document_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_camp_request" DROP CONSTRAINT "ahc_camp_request_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_checkup" DROP CONSTRAINT "ahc_checkup_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_claim_file" DROP CONSTRAINT "ahc_claim_file_checkupId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_claim_note" DROP CONSTRAINT "ahc_claim_note_checkupId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_completion_event" DROP CONSTRAINT "ahc_completion_event_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "public"."ahc_escalation" DROP CONSTRAINT "ahc_escalation_employeeId_fkey";

-- DropIndex
DROP INDEX "public"."ahc_appointment_employeeId_idx";

-- DropIndex
DROP INDEX "public"."ahc_employee_isEligible_isStatutory40Plus_idx";

-- AlterTable
ALTER TABLE "public"."ahc_appointment" DROP COLUMN "appointmentDate",
DROP COLUMN "bookedBy",
DROP COLUMN "createdAt",
DROP COLUMN "deliveryMode",
DROP COLUMN "doctorShareConsent",
DROP COLUMN "isCamp",
DROP COLUMN "paymentMode",
DROP COLUMN "provider",
DROP COLUMN "providerNetwork",
DROP COLUMN "reimbursementAmount",
DROP COLUMN "reimbursementStatus",
DROP COLUMN "slotId",
DROP COLUMN "slotStart",
DROP COLUMN "status",
DROP COLUMN "subject",
ADD COLUMN     "ahcDoneFor" TEXT NOT NULL,
ADD COLUMN     "ahcDoneOn" DATE NOT NULL,
ADD COLUMN     "city" TEXT NOT NULL,
ADD COLUMN     "comments" TEXT,
ADD COLUMN     "hospitalName" TEXT NOT NULL,
ADD COLUMN     "icCode" TEXT NOT NULL,
ADD COLUMN     "jobCode" TEXT NOT NULL,
ADD COLUMN     "psno" TEXT NOT NULL,
ADD COLUMN     "source" TEXT NOT NULL,
ADD COLUMN     "staffName" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "public"."ahc_employee" DROP COLUMN "address",
DROP COLUMN "age",
DROP COLUMN "city",
DROP COLUMN "completionStatus",
DROP COLUMN "deliveryMode",
DROP COLUMN "department",
DROP COLUMN "eligibilityRule",
DROP COLUMN "employmentStatus",
DROP COLUMN "fullName",
DROP COLUMN "hireDate",
DROP COLUMN "hrbpName",
DROP COLUMN "isEligible",
DROP COLUMN "isStatutory40Plus",
DROP COLUMN "lastCheckupDate",
DROP COLUMN "locality",
DROP COLUMN "location",
DROP COLUMN "packageTier",
DROP COLUMN "roleRiskCategory",
DROP COLUMN "spouseAge",
DROP COLUMN "spouseEligible",
DROP COLUMN "spouseName",
ADD COLUMN     "baseLocation" TEXT NOT NULL,
ADD COLUMN     "baseLocationDescription" TEXT NOT NULL,
ADD COLUMN     "businessUnitDescription" TEXT NOT NULL,
ADD COLUMN     "dateOfBirth" DATE NOT NULL,
ADD COLUMN     "dateOfHiring" DATE NOT NULL,
ADD COLUMN     "grade" TEXT NOT NULL,
ADD COLUMN     "hrmanagerId" TEXT NOT NULL,
ADD COLUMN     "hrmanagerName" TEXT,
ADD COLUMN     "icDescription" TEXT NOT NULL,
ADD COLUMN     "payGrade" TEXT NOT NULL,
ADD COLUMN     "phoneNumber" TEXT NOT NULL,
ADD COLUMN     "sbg" TEXT NOT NULL,
ADD COLUMN     "sbgDescription" TEXT NOT NULL,
ADD COLUMN     "username" TEXT NOT NULL;

-- DropTable
DROP TABLE "public"."ahc_agent_message";

-- DropTable
DROP TABLE "public"."ahc_audit_log";

-- DropTable
DROP TABLE "public"."ahc_bill_document";

-- DropTable
DROP TABLE "public"."ahc_camp_plan";

-- DropTable
DROP TABLE "public"."ahc_camp_request";

-- DropTable
DROP TABLE "public"."ahc_checkup";

-- DropTable
DROP TABLE "public"."ahc_claim_file";

-- DropTable
DROP TABLE "public"."ahc_claim_note";

-- DropTable
DROP TABLE "public"."ahc_completion_event";

-- DropTable
DROP TABLE "public"."ahc_cycle";

-- DropTable
DROP TABLE "public"."ahc_escalation";

-- DropTable
DROP TABLE "public"."ahc_slot";
