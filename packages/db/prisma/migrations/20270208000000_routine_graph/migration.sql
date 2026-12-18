ALTER TABLE "routines" ADD COLUMN "graph" JSONB;
ALTER TABLE "routines" ADD COLUMN "draftGraph" JSONB;
ALTER TABLE "routines" ADD COLUMN "graphLayout" JSONB;
ALTER TABLE "routine_chain_runs" ADD COLUMN "graph" JSONB;
