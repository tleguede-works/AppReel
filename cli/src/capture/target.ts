import type { Locator, Page } from "playwright";
import type { Target } from "../scenario/schema.js";

type AriaRole = Parameters<Page["getByRole"]>[0];

/** `/pattern/flags` becomes a RegExp; anything else stays a plain string. */
export function toMatcher(value: string): string | RegExp {
  const match = /^\/(.+)\/([dgimsuy]*)$/.exec(value);
  return match ? new RegExp(match[1]!, match[2]) : value;
}

export function locate(page: Page, target: Target): Locator {
  let locator: Locator;
  if ("role" in target) {
    locator = page.getByRole(target.role as AriaRole, target.name ? { name: toMatcher(target.name) } : {});
  } else if ("label" in target) {
    locator = page.getByLabel(toMatcher(target.label));
  } else {
    locator = page.getByText(toMatcher(target.text));
  }
  // Several matches are common (header and footer links); the visible one is the one shown on screen.
  return target.nth === undefined ? locator.filter({ visible: true }).first() : locator.nth(target.nth);
}
