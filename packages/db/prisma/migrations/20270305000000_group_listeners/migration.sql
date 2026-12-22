ALTER TABLE "messaging_channel_members"
  ADD COLUMN "displayName" TEXT,
  ADD COLUMN "handle" TEXT,
  ADD COLUMN "listensTo" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
