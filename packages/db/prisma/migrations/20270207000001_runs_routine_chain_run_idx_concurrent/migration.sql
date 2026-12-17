-- Sole statement so CREATE INDEX CONCURRENTLY runs outside an implicit transaction.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "runs_routineChainRunId_idx" ON "runs"("routineChainRunId");
