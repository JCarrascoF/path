-- CreateTable
CREATE TABLE "hazes" (
    "id" TEXT NOT NULL,
    "contentMdx" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hazes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "haze_tags" (
    "hazeId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "haze_tags_pkey" PRIMARY KEY ("hazeId","tagId")
);

-- CreateIndex
CREATE INDEX "hazes_createdAt_idx" ON "hazes"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");

-- CreateIndex
CREATE INDEX "tags_name_idx" ON "tags"("name" DESC);

-- CreateIndex
CREATE INDEX "haze_tags_tagId_idx" ON "haze_tags"("tagId");

-- AddForeignKey
ALTER TABLE "haze_tags" ADD CONSTRAINT "haze_tags_hazeId_fkey" FOREIGN KEY ("hazeId") REFERENCES "hazes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "haze_tags" ADD CONSTRAINT "haze_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
