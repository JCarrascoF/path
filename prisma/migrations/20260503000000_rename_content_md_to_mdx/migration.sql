-- RenameColumn: contentMd -> contentMdx (D1: MDX como formato canónico)
ALTER TABLE "documents" RENAME COLUMN "contentMd" TO "contentMdx";
