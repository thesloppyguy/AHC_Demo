-- AlterTable
ALTER TABLE "public"."ahc_appointment" ADD COLUMN     "doctorShareConsent" TEXT NOT NULL DEFAULT 'NOT_REQUESTED';
