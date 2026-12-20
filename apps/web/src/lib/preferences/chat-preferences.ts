import type { ChatPreferences } from "@rakazo/contracts";
import type { SpaceQueries } from "../query/query";
import { responseStreamingPreference } from "./response-streaming";

export const deviceChatPreferences = {
  streamReplies: responseStreamingPreference,
};

export function chatPreferencesQuery(queries: SpaceQueries, userId?: string | null) {
  return {
    ...queries.me.queryOptions(),
    enabled: Boolean(userId),
    refetchOnWindowFocus: "always" as const,
  };
}

export function useChatPreferences(saved: ChatPreferences | undefined) {
  const streamReplies = deviceChatPreferences.streamReplies.use();
  return {
    streamReplies: saved?.streamReplies ?? streamReplies,
  };
}
