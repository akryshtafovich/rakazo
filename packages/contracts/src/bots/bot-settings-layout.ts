/** Shared section membership and order; surfaces omit unavailable capabilities. */
export const BOT_SETTINGS_SECTIONS = {
  openWork: ["scratchpad"],
  instructions: ["instructions"],
  model: ["model", "thinking"],
  chat: ["replyMode", "readAloud", "voice", "dailyCheckIns"],
  computer: ["computer"],
  memory: ["knowledge", "memoryScope"],
  otherBots: ["description", "crossSpaceCommunication", "fleetManagement"],
  rest: ["disabledTools", "credentials", "skills", "export", "clear"],
} as const;

/** Labels stay literal in each platform's translation calls. */
export const BOT_COMPUTER_MODES = ["team", "dedicated"] as const;
