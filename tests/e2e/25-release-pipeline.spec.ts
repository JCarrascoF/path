import { test, expect } from "@playwright/test";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Release & Deployment Pipeline — T1–T11 (1:1 con docs/product/spec/release-pipeline.md).
 *
 * Verificación de artefactos del pipeline (ficheros, scripts, imágenes, tags).
 * No hay UI que testar — la "E2E" es el flujo bump → build → deploy.
 * Los tests inspeccionan el contenido, no ejecutan la CI ni despliegan.
 */

const RUN = (cmd: string) =>
  execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const readFile = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");

test.describe("release-pipeline", () => {
  test("T1: package.json tiene version SemVer válida y no existe bump-version.sh", () => {
    const pkg = JSON.parse(readFile("package.json"));
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
    expect(pkg.scripts?.["bump-version"]).toBeUndefined();
    expect(existsSync(join(process.cwd(), "scripts/bump-version.sh"))).toBe(false);
  });

  test("T1b: spec y README documentan el formato de tag de prerelease vX.Y.Z-<suffix>", () => {
    const spec = readFile("docs/product/spec/release-pipeline.md");
    const readme = readFile("README.md");
    expect(spec).toMatch(/vX\.Y\.Z-<suffix>/);
    expect(spec).toMatch(/npm version prerelease --preid=/);
    expect(readme).toMatch(/npm version prerelease --preid=/);
  });

  test("T2: Dockerfile es multi-stage + entrypoint con prisma migrate deploy + public en build y runtime", () => {
    const dockerfile = readFile("Dockerfile");
    expect(dockerfile).toMatch(/FROM\s+\S+\s+AS\s+builder/i);
    expect(dockerfile).toMatch(/FROM\s+\S+/); // segunda FROM (runtime)
    expect(dockerfile).toMatch(/prisma migrate deploy/);
    // R6b: public/ se copia en la etapa de build y se propaga al runtime
    expect(dockerfile).toMatch(/^COPY\s+public\s+\.\/public$/m);
    expect(dockerfile).toMatch(/^COPY\s+--from=builder\s+\/app\/public\s+\.\/public$/m);
    // Multi-stage: dos FROM distintos
    const fromCount = (dockerfile.match(/^FROM\s+\S+/gm) || []).length;
    expect(fromCount).toBeGreaterThanOrEqual(2);
  });

  test("T3: .github/workflows/release.yml — tag v* + workflow_call + build-push con ghcr.io tags", () => {
    const wf = readFile(".github/workflows/release.yml");
    expect(wf).toMatch(/on:\s*\n\s*push:\s*\n\s*tags:/);
    expect(wf).toMatch(/'v\*'/);
    expect(wf).toMatch(/workflow_call:\s*\n\s*inputs:\s*\n\s*tag:/);
    expect(wf).toMatch(/inputs\.tag/);
    expect(wf).toMatch(/github\.ref_name/);
    expect(wf).toMatch(/docker\/build-push-action/);
    expect(wf).toMatch(/ghcr\.io\/.*:\$\{TAG\}/);
    expect(wf).toMatch(/ghcr\.io\/.*:latest/);
    expect(wf).toMatch(/!= \*-\*/);
    // latest is tagged locally before being pushed
    expect(wf).toMatch(/docker tag /);
    const tagIdx = wf.indexOf("docker tag");
    const latestPushIdx = wf.indexOf("docker push \"${{ steps.image-tags.outputs.latest_tag }}\"");
    expect(tagIdx).toBeGreaterThan(-1);
    expect(latestPushIdx).toBeGreaterThan(tagIdx);
  });

  test("T4: .github/workflows/main.yml — push main + tsc/lint (sin Playwright) + auto-tag + release workflow_call", () => {
    const wf = readFile(".github/workflows/main.yml");
    expect(wf).toMatch(/on:\s*\n\s*push:\s*\n\s*branches:\s*\n\s*-\s*main/);
    expect(wf).toMatch(/tsc --noEmit/);
    expect(wf).toMatch(/npm run lint/);
    expect(wf).not.toMatch(/[Pp]laywright/);
    expect(wf).toMatch(/auto-tag:\s*\n\s*needs:\s*quality/);
    expect(wf).toMatch(/package\.json/);
    expect(wf).not.toMatch(/version\.json/);
    expect(wf).toMatch(/git ls-remote/);
    expect(wf).toMatch(/release:\s*\n\s*needs:\s*auto-tag/);
    expect(wf).toMatch(/uses:\s*\.\/\.github\/workflows\/release\.yml/);
  });

  test("T5: compose files tienen healthcheck en app (/api/health) + /api/health existe + legacy scripts ausentes", () => {
    const healthRoute = join(process.cwd(), "src", "app", "api", "health", "route.ts");
    expect(existsSync(healthRoute)).toBe(true);

    for (const compose of ["docker-compose.dev.yml", "docker-compose.test.yml", "docker-compose.prod.yml"]) {
      const content = readFile(compose);
      expect(content).toMatch(/healthcheck:/);
      expect(content).toMatch(/\/api\/health/);
    }

    expect(existsSync(join(process.cwd(), "scripts", "deploy.sh"))).toBe(false);
    expect(existsSync(join(process.cwd(), "scripts", "rollback.sh"))).toBe(false);
  });

  test("T6: docker-compose.test.yml — puertos 3002/5434 + volume pgdata-test + ${IMAGE_TAG}", () => {
    const compose = readFile("docker-compose.test.yml");
    expect(compose).toMatch(/3002:3000/);
    expect(compose).toMatch(/5434:5432/);
    expect(compose).toMatch(/pgdata-test/);
    expect(compose).toMatch(/IMAGE_TAG/);
    expect(compose).toMatch(/ghcr\.io\/.*path:\$\{IMAGE_TAG/);
  });

  test("T7: .gitignore excluye .env* (excepto .env.example), data/, node_modules, .next, playwright-report, test-results", () => {
    const gi = readFile(".gitignore");
    expect(gi).toMatch(/\.env\b|\.env$/m);
    expect(gi).toMatch(/!\.env\.example/);
    expect(gi).toMatch(/data\//);
    expect(gi).toMatch(/node_modules/);
    expect(gi).toMatch(/\.next\//);
    expect(gi).toMatch(/playwright-report\//);
    expect(gi).toMatch(/test-results\//);
  });

  test("T8: .env.example existe y documenta IMAGE_TAG + DATABASE_URL", () => {
    const env = readFile(".env.example");
    expect(env).toMatch(/IMAGE_TAG=/);
    expect(env).toMatch(/DATABASE_URL=/);
  });

  test("T9: prisma/migrations/ existe y tiene al menos una carpeta de migración con un .sql", () => {
    const dir = join(process.cwd(), "prisma", "migrations");
    expect(existsSync(dir)).toBe(true);
    const hasSql = RUN(`find prisma/migrations -name '*.sql' -maxdepth 2`).split("\n").filter(Boolean);
    expect(hasSql.length).toBeGreaterThan(0);
  });

  test("T10: flujo backup preferido — /api/export + /api/import + wrappers exist", () => {
    const exportRoute = readFile("src/app/api/export/route.ts");
    expect(exportRoute).toMatch(/export\s+(async\s+)?function\s+GET/);
    const importRoute = readFile("src/app/api/import/route.ts");
    expect(importRoute).toMatch(/export\s+(async\s+)?function\s+POST/);
    expect(existsSync("scripts/export-data.sh")).toBe(true);
    expect(existsSync("scripts/import-data.sh")).toBe(true);
    expect(existsSync("scripts/backup.sh")).toBe(true);
  });

  test("T11: release.yml — smoke del runtime antes del push (build local + boot + /api/health)", () => {
    const wf = readFile(".github/workflows/release.yml");
    // Build local sin push + load
    expect(wf).toMatch(/push:\s*false/);
    expect(wf).toMatch(/load:\s*true/);
    // Smoke antes del push, via scripts/smoke.sh
    expect(wf).toMatch(/scripts\/smoke\.sh/);
    const smokeIdx = wf.indexOf("scripts/smoke.sh");
    const pushIdx = wf.indexOf("docker push");
    expect(smokeIdx).toBeGreaterThan(-1);
    expect(pushIdx).toBeGreaterThan(smokeIdx);
    // El smoke boot contra un Postgres efímero y espera a /api/health
    const smoke = readFile("scripts/smoke.sh");
    expect(smoke).toMatch(/postgres:16-alpine/);
    expect(smoke).toMatch(/\/api\/health/);
    expect(smoke).toMatch(/curl/);
    // El push sigue pusheando el tag efectivo
    expect(wf).toMatch(/docker push/);
  });

  test("T12: release.yml — crea el GitHub Release tras el push (gh release create + --generate-notes + --prerelease por tag con `-`)", () => {
    const wf = readFile(".github/workflows/release.yml");
    expect(wf).toMatch(/gh release create/);
    expect(wf).toMatch(/--generate-notes/);
    expect(wf).toMatch(/--prerelease/);
    // --prerelease se activa si el tag contiene `-` (mismo criterio que latest)
    expect(wf).toMatch(/TAG\"?\s*==\s*\*-\*/);
    // El release se crea después del push de la imagen
    const pushIdx = wf.indexOf("docker push");
    const releaseIdx = wf.indexOf("gh release create");
    expect(releaseIdx).toBeGreaterThan(pushIdx);
  });

  test("T13: release.yml — permissions: contents: write (además de packages: write)", () => {
    const wf = readFile(".github/workflows/release.yml");
    expect(wf).toMatch(/permissions:/);
    expect(wf).toMatch(/contents:\s*write/);
    expect(wf).toMatch(/packages:\s*write/);
  });

  test("T14: release.yml — sin assets ni notas manuales en la creación del release", () => {
    const wf = readFile(".github/workflows/release.yml");
    // No hay notas manuales ni assets en la creación del release
    expect(wf).not.toMatch(/--notes/);
    expect(wf).not.toMatch(/--assets|-F\s/);
  });
});
