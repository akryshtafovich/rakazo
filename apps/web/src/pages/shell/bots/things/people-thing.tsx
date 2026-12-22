import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot, ConversationMode } from "@rakazo/contracts";
import { ThingRow } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { BotEmailAddressField } from "../../../../components/BotEmailAddressField";
import { useSpaceQueries } from "../../../../lib/query/query";
import { BotAccessSection } from "../bot-access-section";
import { BotChoice } from "../bot-choice";
import { PanelSection } from "../bot-settings-sections";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { PeoplePicture } from "./thing-pictures";

/** Who can use the bot, whether they share one chat, and its address for everyone else. */
export function PeopleThing({
  id,
  row,
  bot,
  name,
  conversationMode,
  onConversationModeChange,
  onUseOwnComputer,
}: {
  id: string;
  row: ThingState;
  bot: Bot;
  name: string;
  conversationMode: ConversationMode;
  onConversationModeChange: (mode: ConversationMode) => void;
  onUseOwnComputer?: () => void;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const email = useQuery(queries.bots.emailAddress.queryOptions({ input: { botId: bot.id } })).data;
  const privateChats = conversationMode === "private";
  // Only someone who can switch it sees a shared bot's choice; a private bot always says so.
  const chats = bot.canChangeConversationMode || privateChats;
  if (!bot.canManageAccess && !chats && !email) return null;
  const everyone = bot.access !== "selected";
  return (
    <ThingRow
      {...row}
      picture={<PeoplePicture everyone={everyone} />}
      name={t`People`}
      summary={factLine([
        everyone ? t`Everyone in Space` : t`Selected people`,
        privateChats ? t`a private chat each` : t`one shared chat`,
      ])}
    >
      <div className="space-y-4">
        {bot.canManageAccess ? (
          <BotAccessSection
            botId={bot.id}
            refreshKey={`${bot.computerMode ?? ""}:${bot.updatedAt}`}
            privateChats={bot.conversationMode === "private"}
            onUseOwnComputer={onUseOwnComputer}
          />
        ) : null}
        {chats ? (
          <PanelSection label={<Trans>Chats</Trans>}>
            <BotChoice<ConversationMode>
              id={`${id}-conversations`}
              label={t`Chats`}
              value={conversationMode}
              disabled={!bot.canChangeConversationMode}
              options={[
                { value: "shared", label: t`One shared chat` },
                { value: "private", label: t`A private chat each` },
              ]}
              onChange={onConversationModeChange}
            />
          </PanelSection>
        ) : null}
        {email ? (
          <PanelSection label={<Trans>Email address</Trans>}>
            <div data-testid="bot-email">
              <BotEmailAddressField
                bot={{ id: bot.id, name }}
                domain={email.domain}
                address={email.address}
              />
            </div>
          </PanelSection>
        ) : null}
      </div>
    </ThingRow>
  );
}
