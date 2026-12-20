-- Off, Ask or Allow chosen per bot and ability. A built-in ability's Off lives in disabledBuiltinTools.
CREATE TABLE "bot_ability_rules" (
    "botId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    -- Who chose the level; a chosen Allow applies only to that person's runs.
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bot_ability_rules_pkey" PRIMARY KEY ("botId","action")
);

ALTER TABLE "bot_ability_rules" ADD CONSTRAINT "bot_ability_rules_botId_fkey" FOREIGN KEY ("botId") REFERENCES "bots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bot_ability_rules" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bot_ability_rules_tenant" ON "bot_ability_rules"
    USING (EXISTS (
      SELECT 1 FROM "bots" b
      WHERE b."id" = "bot_ability_rules"."botId"
        AND b."spaceId" = NULLIF(current_setting('app.space_id', true), '')
    ));
CREATE POLICY "bot_ability_rules_system" ON "bot_ability_rules"
    USING ((SELECT app_rls_bypass()));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rakazo_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "bot_ability_rules" TO rakazo_app;
  END IF;
END $$;
