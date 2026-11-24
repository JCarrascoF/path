/**
 * Playwright global teardown: removes the ephemeral Postgres container
 * started by `globalSetup` so no test containers remain running.
 */
import { stopEphemeralDatabase } from "./helpers/db";

export default async function globalTeardown(): Promise<void> {
  const container = process.env.PW_EPHEMERAL_DB_CONTAINER;
  if (!container) return;

  console.log(`[globalTeardown] removing ephemeral Postgres (${container})...`);
  stopEphemeralDatabase(container);
}
