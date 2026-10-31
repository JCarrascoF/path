import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { resetDatabase } from "./db";

export const test = base.extend<{ _resetDatabase: void }>({
  _resetDatabase: [
    async ({}, use) => {
      await resetDatabase();
      await use();
    },
    { auto: true },
  ],
});

export { expect };
export type { Page };
