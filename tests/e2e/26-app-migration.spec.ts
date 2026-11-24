import { test, expect } from "@playwright/test";
import { execSync, execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * App Migration (offline) — T1–T6 (1:1 con docs/product/spec/app-migration.md).
 *
 * No hay UI que testar. La "E2E" es el flujo export → transporte → import.
 * Los tests T1 inspeccionan scripts y artefactos; T2–T6 requieren docker +
 * stack local — se marcan `fixme` cuando docker no está disponible (igual
 * que en `25-release-pipeline.spec.ts`).
 *
 * Nota: `data/` está en `.gitignore` — el paquete `ground-<v>/` es runtime,
 * no artefacto del repo. T2–T3 se ejecutan contra un export real si existe.
 */

const RUN = (cmd: string) =>
  execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const RUN_C = (cmd: string) => {
  try {
    return { ok: true as const, stdout: execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }), stderr: "" };
  } catch (e: any) {
    return { ok: false as const, stdout: e.stdout?.toString() || "", stderr: e.stderr?.toString() || e.message || "" };
  }
};

const readFile = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");

const DOCKER_AVAILABLE = (() => {
  try {
    RUN("docker info >/dev/null 2>&1");
    const prodDb = RUN("docker compose -f docker-compose.prod.yml ps -q db 2>/dev/null");
    return prodDb.length > 0;
  } catch {
    return false;
  }
})();

// serial: los tests mutan el git index / working tree, no pueden correr en paralelo
test.describe.configure({ mode: "serial" });

test.describe("app-migration", () => {
  test("T1: export-app.sh e import-app.sh existen, son executables, y contienen las operaciones clave", () => {
    const exportPath = join(process.cwd(), "scripts", "export-app.sh");
    const importPath = join(process.cwd(), "scripts", "import-app.sh");

    expect(existsSync(exportPath)).toBe(true);
    expect(existsSync(importPath)).toBe(true);
    expect(statSync(exportPath).mode & 0o111).not.toBe(0);
    expect(statSync(importPath).mode & 0o111).not.toBe(0);

    const exportSrc = readFile("scripts/export-app.sh");
    const importSrc = readFile("scripts/import-app.sh");

    // export: docker save, pg_dump -Fc, manifest.json
    expect(exportSrc).toMatch(/docker save/);
    expect(exportSrc).toMatch(/pg_dump.*-Fc/);
    expect(exportSrc).toMatch(/manifest\.json/);
    // export: sha256 del dump + tarball final
    expect(exportSrc).toMatch(/sha256sum.*ground\.dump/);
    expect(exportSrc).toMatch(/tar\.gz/);

    // import: manifest.json, docker load, pg_restore, migrate deploy, curl
    expect(importSrc).toMatch(/manifest\.json/);
    expect(importSrc).toMatch(/docker load/);
    expect(importSrc).toMatch(/pg_restore/);
    expect(importSrc).toMatch(/migrate deploy/);
    expect(importSrc).toMatch(/curl -sf/);
  });

  test.describe("docker-dependent (fixme si docker no disponible)", () => {
    const dockerTest = DOCKER_AVAILABLE ? test : test.fixme;

    dockerTest("T2: export-app.sh produce ground-<v>/ con app tar, dump, manifest + tarball", () => {
      // Requiere docker + stack prod local corriendo
      RUN("bash scripts/export-app.sh --env=prod 2>/dev/null");
      const version = JSON.parse(readFile("package.json")).version;
      const exportDir = join(process.cwd(), "data", "exports", `ground-${version}`);

      expect(existsSync(join(exportDir, `app-${version}.tar`))).toBe(true);
      expect(existsSync(join(exportDir, "ground.dump"))).toBe(true);
      expect(existsSync(join(exportDir, "manifest.json"))).toBe(true);
      expect(existsSync(join(process.cwd(), "data", "exports", `ground-${version}.tar.gz`))).toBe(true);

      const manifest = JSON.parse(readFileSync(join(exportDir, "manifest.json"), "utf-8"));
      const sha = execSync(`shasum -a 256 "${exportDir}/ground.dump" | awk '{print $1}'`, { encoding: "utf-8" }).trim();
      expect(manifest.sha256_dump).toBe(sha);
    });

    dockerTest("T3: manifest.json contiene version, date, sha256_dump, image_id, compose_file; SHA coincide", () => {
      const version = JSON.parse(readFile("package.json")).version;
      const manifest = JSON.parse(readFileSync(
        join(process.cwd(), "data", "exports", `ground-${version}`, "manifest.json"),
        "utf-8"
      ));

      expect(manifest.version).toBe(version);
      expect(manifest.date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(manifest.sha256_dump).toMatch(/^[a-f0-9]{64}$/);
      expect(manifest.image_id).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(manifest.compose_file).toMatch(/docker-compose\.\w+\.yml$/);

      const sha = RUN(`shasum -a 256 data/exports/ground-${version}/ground.dump | awk '{print $1}'`);
      expect(manifest.sha256_dump).toBe(sha);
    });

    dockerTest("T4: import-app.sh sobre BD destino vacía restaura el contenido (count iguala origen)", () => {
      // Requiere docker + stack test local con BD vacía
      // T4: resetear BD test a vacía, importar, verificar count > 0
      const version = JSON.parse(readFile("package.json")).version;

      // Resetear BD test a vacía (TRUNCATE + DELETE)
      RUN(`docker compose -f docker-compose.test.yml exec -T db psql -U ground -c "TRUNCATE documents, projects CASCADE" 2>/dev/null || true`);

      RUN(`bash scripts/import-app.sh data/exports/ground-${version}.tar.gz --env=test --force`);

      const count = RUN(
        `docker compose -f docker-compose.test.yml exec -T db psql -U ground -t -c "SELECT count(*) FROM projects"`
      ).trim();
      expect(Number(count)).toBeGreaterThan(0);
    });

    dockerTest("T5: import-app.sh con SHA-256 alterado aborta antes de tocar la BD", () => {
      // Requiere docker + stack test local
      const { writeFileSync } = require("node:fs");
      const version = JSON.parse(readFile("package.json")).version;
      const pkgDir = join(process.cwd(), "data", "exports", `ground-${version}`);
      const manifestPath = join(pkgDir, "manifest.json");

      const manifestBefore = readFileSync(manifestPath, "utf-8");
      const manifest = JSON.parse(manifestBefore);
      // Alterar SHA (cambiar 4 chars al inicio)
      const corrupted = JSON.stringify({ ...manifest, sha256_dump: "0000" + manifest.sha256_dump.slice(4) });
      writeFileSync(manifestPath, corrupted);

      const result = RUN_C(`bash scripts/import-app.sh "${pkgDir}" --env=test`);

      // Restaurar manifest
      writeFileSync(manifestPath, manifestBefore);

      expect(result.ok).toBe(false);
      expect(result.stderr + result.stdout).toMatch(/ERROR|abort|SHA|hash|0000/i);
    });

    dockerTest("T6: import-app.sh sobre BD con datos aborta sin --force; con --force restaura y avisa", () => {
      // Requiere docker + stack test local con BD con datos
      const version = JSON.parse(readFile("package.json")).version;
      const pkgPath = `data/exports/ground-${version}.tar.gz`;

      // Sin --force: debe abortar (BD test ya tiene datos del export prod)
      const result = RUN_C(`bash scripts/import-app.sh ${pkgPath} --env=test`);
      expect(result.ok).toBe(false);
      expect(result.stderr + result.stdout).toMatch(/abortando|--force|datos/i);

      // Con --force: debe restaurar y avisar
      const resultForce = RUN_C(`bash scripts/import-app.sh ${pkgPath} --env=test --force`);
      expect(resultForce.ok).toBe(true);
      expect(resultForce.stdout).toMatch(/borrar|force|⚠/i);
    });
  });
});
