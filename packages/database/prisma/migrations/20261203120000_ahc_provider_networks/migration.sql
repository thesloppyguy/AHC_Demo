-- AlterTable
ALTER TABLE "public"."ahc_appointment" ADD COLUMN     "paymentMode" TEXT NOT NULL DEFAULT 'REIMBURSEMENT',
ADD COLUMN     "providerNetwork" TEXT NOT NULL DEFAULT 'SELF';

-- AlterTable
ALTER TABLE "public"."ahc_checkup" ADD COLUMN     "paymentMode" TEXT NOT NULL DEFAULT 'REIMBURSEMENT',
ADD COLUMN     "providerNetwork" TEXT NOT NULL DEFAULT 'SELF';
