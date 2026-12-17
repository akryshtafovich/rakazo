ALTER TABLE "routines" ADD COLUMN "steps" JSONB;
ALTER TABLE "routines" ADD COLUMN "draftSteps" JSONB;
ALTER TABLE "routines" ADD COLUMN "liveVersion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "routine_chain_runs" (
    "id" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "steps" JSONB NOT NULL,
    "state" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "startEvent" JSONB NOT NULL,
    "waitingStepId" TEXT,
    "startKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "routine_chain_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "routine_chain_runs_routineId_fkey" FOREIGN KEY ("routineId")
        REFERENCES "routines"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "routine_chain_runs_spaceId_routineId_createdAt_idx" ON "routine_chain_runs"("spaceId", "routineId", "createdAt" DESC);
CREATE INDEX "routine_chain_runs_spaceId_userId_status_idx" ON "routine_chain_runs"("spaceId", "userId", "status");
CREATE UNIQUE INDEX "routine_chain_runs_routineId_startKey_key" ON "routine_chain_runs"("routineId", "startKey");
CREATE INDEX "routine_chain_runs_status_updatedAt_idx" ON "routine_chain_runs"("status", "updatedAt");

ALTER TABLE "routine_chain_runs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "routine_chain_runs_tenant" ON "routine_chain_runs"
    USING ("spaceId" = current_setting('app.space_id', true) AND "userId" = current_setting('app.user_id', true));
CREATE POLICY "routine_chain_runs_system" ON "routine_chain_runs"
    USING ((SELECT app_rls_bypass()));

ALTER TABLE "runs" ADD COLUMN "routineChainRunId" TEXT;
ALTER TABLE "runs" ADD COLUMN "routineStepId" TEXT;
ALTER TABLE "runs" ADD CONSTRAINT "runs_routineChainRunId_fkey" FOREIGN KEY ("routineChainRunId")
    REFERENCES "routine_chain_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;
