import type { Hono } from "hono";
import { storeInboundAttachment } from "../content/artifacts.js";
import { mountEmailInboundRoute } from "../email/email-inbound.js";
import type { RouterDeps } from "../router.js";
import { routineChainDeps } from "../routes/routine-chains.js";
import { mountWebhookHttpRoutes } from "./webhook.js";

/** Webhook, GitHub and email deliveries that start a bot's routines. */
export function mountInboundRoutes(
  app: Hono,
  deps: RouterDeps,
  inboundEmail: { domain: string; secret: string } | undefined,
) {
  const { prisma, secrets, events, jobs, artifacts } = deps;
  const routineChains = routineChainDeps(deps);
  mountWebhookHttpRoutes(app, { prisma, secrets, events, jobs, routineChains });
  if (!inboundEmail) return;
  mountEmailInboundRoute(app, {
    prisma,
    events,
    jobs,
    routineChains,
    ...inboundEmail,
    storeAttachment: ({ spaceId, userId, ...input }) =>
      storeInboundAttachment(
        { prisma, artifacts, maxUploadSizeBytes: deps.env.maxUploadSizeBytes },
        { spaceId, userId },
        input,
      ),
  });
}
