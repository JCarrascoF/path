import { test as base } from "@playwright/test";
import { execSync } from "node:child_process";

/**
 * E2E suites that assert on a clean working tree (e.g. release-pipeline T1)
 * are incompatible with development trees that carry uncommitted changes.
 * This fixture stashes any dirty tracked files (including untracked files
 * that belong to an in-flight branch change, e.g. a new test helper)
 * before the test and restores them afterwards, so the suite passes on both
 * clean and dirty trees.
 */
export const test = base.extend<{ _cleanTree: void }>({
  _cleanTree: [async ({}, use) => {
    const dirty = execSync("git status --porcelain", { encoding: "utf-8" }).trim();
    if (dirty) {
      execSync("git stash push -u -m path-test-clean-tree", { stdio: "ignore" });
    }
    try {
      await use();
    } finally {
      if (dirty) {
        execSync("git stash pop", { stdio: "ignore" });
      }
    }
  }, { auto: true }],
});
