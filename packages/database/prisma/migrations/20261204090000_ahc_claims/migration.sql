-- AlterTable
ALTER TABLE "public"."ahc_bill_document" ADD COLUMN     "checkupId" TEXT;

-- CreateTable
CREATE TABLE "public"."ahc_claim_file" (
    "id" TEXT NOT NULL,
    "checkupId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_claim_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ahc_claim_note" (
    "id" TEXT NOT NULL,
    "checkupId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ahc_claim_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ahc_claim_file_checkupId_idx" ON "public"."ahc_claim_file"("checkupId");

-- CreateIndex
CREATE INDEX "ahc_claim_note_checkupId_createdAt_idx" ON "public"."ahc_claim_note"("checkupId", "createdAt");

-- CreateIndex
CREATE INDEX "ahc_bill_document_checkupId_idx" ON "public"."ahc_bill_document"("checkupId");

-- AddForeignKey
ALTER TABLE "public"."ahc_bill_document" ADD CONSTRAINT "ahc_bill_document_checkupId_fkey" FOREIGN KEY ("checkupId") REFERENCES "public"."ahc_checkup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_claim_file" ADD CONSTRAINT "ahc_claim_file_checkupId_fkey" FOREIGN KEY ("checkupId") REFERENCES "public"."ahc_checkup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ahc_claim_note" ADD CONSTRAINT "ahc_claim_note_checkupId_fkey" FOREIGN KEY ("checkupId") REFERENCES "public"."ahc_checkup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

