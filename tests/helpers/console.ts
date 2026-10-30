/**
 * Console-warning capture helpers.
 *
 * Playwright does NOT fail a test on the page's own console warnings — only
 * on its protocol errors. React warns (without throwing) when a list of
 * children is rendered without a `key` prop, so the app keeps working but a
 * developer sees the warning in the browser console. These helpers let a test
 * assert that the console stays clean of a known class of warning.
 */
import { Page } from "@playwright/test";

export type ConsoleMessage = {
  type: string;
  text: string;
};

/**
 * Starts capturing the page's console output. Returns an array of `{type,
 * text}` entries for every console message emitted from the page for the
 * lifetime of the `page`. Call this once per test (e.g. right after
 * `gotoApp`) so messages fired during setup are also recorded.
 */
export function collectConsole(page: Page): ConsoleMessage[] {
  const messages: ConsoleMessage[] = [];
  page.on("console", (msg) => {
    messages.push({ type: msg.type(), text: msg.text() });
  });
  return messages;
}

/**
 * Filters captured messages to warnings and errors.
 *
 * React emits its key / hook warnings via `console.error` in dev, which
 * Playwright surfaces with type `"error"`, so both `error` and `warning`
 * messages are included here.
 */
export function warningsOf(messages: ConsoleMessage[]): string[] {
  return messages
    .filter((m) => m.type === "warning" || m.type === "error")
    .map((m) => m.text);
}

/**
 * React's key warning text differs slightly by version, so match the stable
 * fragment. Returns the captured warnings whose text contains any of the
 * given substrings.
 */
export function warningsMatching(
  messages: ConsoleMessage[],
  substring: string
): string[] {
  return warningsOf(messages).filter((t) => t.includes(substring));
}
