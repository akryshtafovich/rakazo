-- Additive: older releases never read it.
CREATE TABLE "bot_changes" (
    "id" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "messageId" TEXT,
    "threadId" TEXT,
    "runId" TEXT,
    "userId" TEXT,
    "versionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bot_changes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bot_changes_source_check" CHECK ("source" IN ('settings', 'chat')),
    CONSTRAINT "bot_changes_botId_spaceId_fkey" FOREIGN KEY ("botId", "spaceId") REFERENCES "bots"("id", "spaceId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "bot_changes_botId_createdAt_idx" ON "bot_changes"("botId", "createdAt");

ALTER TABLE "bot_changes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bot_changes_tenant" ON "bot_changes"
    USING ("spaceId" = NULLIF(current_setting('app.space_id', true), ''));
CREATE POLICY "bot_changes_system" ON "bot_changes"
    USING ((SELECT app_rls_bypass()));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rakazo_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "bot_changes" TO rakazo_app;
  END IF;
END $$;
