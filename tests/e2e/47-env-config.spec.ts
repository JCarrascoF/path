import { test, expect } from "@playwright/test";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Environment Variable Configuration — T1–T2 (1:1 con docs/product/spec/env-config.md).
 *
 * Verificación estática de artefactos (ficheros): no hay UI ni BD que testar.
 * Mismo enfoque que `25-release-pipeline.spec.ts` (inspección vía bash/readFileSync).
 */

const RUN = (cmd: string) =>
  execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const readFile = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");

test.describe("env-config", () => {
  test("T1: todo process.env.<NAME> en src/** es PATH_* o excepción documentada (R3 ∪ X3)", () => {
    // Excepciones: R3 (DATABASE_URL, NODE_ENV, COMPOSE_PROFILES) y X3
    // (ATTACHMENTS_DIR, MAX_ATTACHMENT_SIZE_MB — rename diferido a capacidad propia).
    const allowed = new Set([
      "DATABASE_URL",
      "NODE_ENV",
      "COMPOSE_PROFILES",
      "ATTACHMENTS_DIR",
      "MAX_ATTACHMENT_SIZE_MB",
    ]);
    const out = RUN(
      `grep -rhoE 'process\\.env\\??\\.[A-Za-z_][A-Za-z0-9_]*' src --include='*.ts' --include='*.tsx' || true`,
    );
    const names = [
      ...new Set(
        out
          .split("\n")
          .filter(Boolean)
          .map((m) => m.replace(/^.*\./, "")),
      ),
    ];
    expect(names.length).toBeGreaterThan(0);
    const violations = names.filter((n) => !n.startsWith("PATH_") && !allowed.has(n));
    expect(violations).toEqual([]);
  });

  test("T2: .env.example documenta la convención de nombrado y referencia la spec", () => {
    const env = readFile(".env.example");
    expect(env).toMatch(/Convención de nombrado/);
    expect(env).toMatch(/prefijo `PATH_`/);
    expect(env).toMatch(/docs\/product\/spec\/env-config\.md/);
  });
});
