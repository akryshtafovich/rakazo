import { useSyncExternalStore } from "react";

/**
 * An approval the person turned down whose reason they are typing in the composer. The next
 * message sent in that chat answers the card with `deny` and the text as `reason`.
 */
export type PendingDecline = {
  /** The chat it was declined in: the bot id or group id the composer sends to. */
  threadKey: string;
  target: { botId: string } | { groupId: string };
  runId: string;
  messageId: string;
  botName: string;
};

let current: PendingDecline | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export const pendingDecline = {
  get: (): PendingDecline | null => current,
  set(next: PendingDecline | null) {
    current = next;
    emit();
  },
  /** Forgets the decline for this card once it was answered another way. */
  clear(messageId?: string) {
    if (!current || (messageId && current.messageId !== messageId)) return;
    current = null;
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** The decline waiting for a reason in this chat, if any. */
export function usePendingDecline(threadKey: string | undefined): PendingDecline | null {
  const decline = useSyncExternalStore(pendingDecline.subscribe, pendingDecline.get, () => null);
  return decline && decline.threadKey === threadKey ? decline : null;
}

/** Puts the caret in the chat's message field. */
export function focusComposerField() {
  document.querySelector<HTMLTextAreaElement>('[data-testid="composer-bar"] textarea')?.focus();
}
