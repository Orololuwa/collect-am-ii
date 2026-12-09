/** Fired on window to open the assistant panel and ask it something. */
export const ASK_ASSISTANT_EVENT = "collectam:ask-assistant";

export type AskAssistantDetail = { message: string };

/**
 * Opens the assistant panel in a new chat with `message` typed in the box,
 * ready for the member to change or send. The current page is the context.
 * For buttons like "Draft the quote" on a booking.
 */
export function askAssistant(message: string) {
  window.dispatchEvent(
    new CustomEvent<AskAssistantDetail>(ASK_ASSISTANT_EVENT, {
      detail: { message },
    }),
  );
}
