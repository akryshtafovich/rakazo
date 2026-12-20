import * as z from "zod";
import { Id } from "../ids.js";

/** What a bot may do with one action: never, after a person says yes, or without asking. */
export const AbilityLevelSchema = z.enum(["off", "ask", "allow"]);
export type AbilityLevel = z.infer<typeof AbilityLevelSchema>;

export const AbilityActionId = z.string().min(1).max(80);

export const BotAbilityActionSchema = z.object({
  id: AbilityActionId,
  label: z.string(),
  effect: z.enum(["reads", "changes"]),
  level: AbilityLevelSchema,
  defaultLevel: AbilityLevelSchema,
  /** Someone chose this level for the bot; otherwise it is the default. */
  chosen: z.boolean(),
  /** A Deny in the account or Space rules blocks it whatever the bot's level. */
  blockedByRule: z.boolean().optional(),
});
export type BotAbilityAction = z.infer<typeof BotAbilityActionSchema>;

export const BotAbilityAppSchema = z.object({
  id: z.string(),
  name: z.string(),
  actions: z.array(BotAbilityActionSchema),
});

export const BotAbilitiesSchema = z.object({
  botId: Id,
  /** Whether the reader may change these levels. */
  canEdit: z.boolean(),
  apps: z.array(BotAbilityAppSchema),
});
export type BotAbilities = z.infer<typeof BotAbilitiesSchema>;

export const SetBotAbilityInput = z.object({
  botId: Id,
  actionId: AbilityActionId,
  level: AbilityLevelSchema,
});

/** A level change, with what it replaced so an app can offer Undo. */
export const BotAbilityChangeSchema = z.object({
  botId: Id,
  actionId: AbilityActionId,
  level: AbilityLevelSchema,
  previousLevel: AbilityLevelSchema,
});
export type BotAbilityChange = z.infer<typeof BotAbilityChangeSchema>;

/** How long a refusal reason sent with a denied approval may be. */
export const APPROVAL_REASON_MAX_LENGTH = 2_000;

/** On an approval card: the action it is for, so an app can name it and offer "always" for it. */
export const AskAbilitySchema = z.object({
  botId: Id,
  actionId: AbilityActionId,
  label: z.string(),
  appName: z.string(),
});
