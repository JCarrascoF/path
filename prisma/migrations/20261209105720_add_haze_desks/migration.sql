-- CreateTable
CREATE TABLE "haze_desks" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "order" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "haze_desks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "haze_desks_order_idx" ON "haze_desks"("order");

-- Seed default desk for existing hazes
INSERT INTO "haze_desks" ("id", "order") VALUES ('default_haze_desk_0', 0);

-- AlterTable: add nullable first, backfill, then enforce NOT NULL
ALTER TABLE "hazes" ADD COLUMN "deskId" TEXT;
UPDATE "hazes" SET "deskId" = 'default_haze_desk_0' WHERE "deskId" IS NULL;
ALTER TABLE "hazes" ALTER COLUMN "deskId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "hazes_deskId_idx" ON "hazes"("deskId");

-- AddForeignKey
ALTER TABLE "hazes" ADD CONSTRAINT "hazes_deskId_fkey" FOREIGN KEY ("deskId") REFERENCES "haze_desks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
