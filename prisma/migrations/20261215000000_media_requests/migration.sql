-- CreateTable
CREATE TABLE "MediaRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "details" TEXT,
    "sourceUrl" TEXT,
    "externalId" TEXT,
    "requestedBy" TEXT NOT NULL,
    "requesterId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "status" TEXT NOT NULL DEFAULT 'open'
);

-- CreateIndex
CREATE INDEX "MediaRequest_status_idx" ON "MediaRequest"("status");

-- CreateIndex
CREATE INDEX "MediaRequest_type_idx" ON "MediaRequest"("type");
