#!/usr/bin/env bash
# bump-version [major|minor|patch] [--app=<sub>] [--pre=<label>] [--dry-run]
#
# Actualiza package.json (o src/app/<sub>/version.json), crea tag git. No hace git push.
# Default: minor.
#
# Uso:
#   npm run bump-version                    # minor app (0.1.0 -> 0.2.0)
#   npm run bump-version -- --patch         # patch app (0.1.0 -> 0.1.1)
#   npm run bump-version -- --major         # major app (0.1.0 -> 1.0.0)
#   npm run bump-version -- --app=haze --minor --pre=beta  # haze 0.1.0-beta.1
#   npm run bump-version -- --app=haze --patch                # haze 0.1.1
#   npm run bump-version -- --dry-run       # actualiza version + tag, NO hace commit ni push
set -euo pipefail

PART="minor"
APP=""
PRE=""
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --patch)   PART="patch" ;;
    --major)   PART="major" ;;
    --minor)   PART="minor" ;;
    --app=*)   APP="${arg#--app=}" ;;
    --pre=*)   PRE="${arg#--pre=}" ;;
    --dry-run) DRY_RUN=1 ;;
    *) echo "ERROR: argumento no válido: $arg (usa major|minor|patch|--app=<sub>|--pre=<label>|--dry-run)"; exit 1 ;;
  esac
done

# Validación: --app solo ground|haze|summit
if [[ -n "$APP" ]]; then
  case "$APP" in
    ground|haze|summit) ;;
    *) echo "ERROR: sub-app no válido: $APP (usa ground|haze|summit)"; exit 1 ;;
  esac
fi

if [[ -n "$PRE" && -z "$APP" ]]; then
  echo "ERROR: --pre requiere --app=<sub>"
  exit 1
fi

# --- Release de app ---
if [[ -z "$APP" ]]; then
  # 1. Actualiza package.json (version only, no git tag)
  npm version "$PART" --no-git-tag-version
  NEW_VERSION=$(node -p "require('./package.json').version")

  # 2. Tag (con sufijo si --pre)
  if [[ -n "$PRE" ]]; then
    PRE_NUM=$(node -e "
      const semver = require('semver');
      const v = '${NEW_VERSION}';
      const base = semver.major(v) + '.' + semver.minor(v) + '.' + semver.patch(v);
      console.log(base + '-' + '${PRE}'.replace('.', ''));
    ")
    TAG="v${PRE_NUM}"
  else
    TAG="v${NEW_VERSION}"
  fi

  # 3. Commit
  if [[ "${DRY_RUN}" -eq 0 && -n "$(git status --porcelain)" ]]; then
    FILES_TO_ADD="package.json"
    [[ -f package-lock.json ]] && FILES_TO_ADD="$FILES_TO_ADD package-lock.json"
    git add $FILES_TO_ADD
    git commit -m "chore(release): ${TAG}"
  fi

  # 4. Tag
  git tag "${TAG}"

  echo "Done: ${TAG}"
  if [[ "${DRY_RUN}" -eq 0 ]]; then
    echo "Next: git push && git push origin ${TAG}   (si el repo tiene un remoto)"
  fi
  exit 0
fi

# --- Release de sub-app ---
VERSION_FILE="src/app/${APP}/version.json"
if [[ ! -f "$VERSION_FILE" ]]; then
  echo "ERROR: no existe ${VERSION_FILE}"
  exit 1
fi

CURRENT_VERSION=$(node -p "require('./${VERSION_FILE}').version")
NEW_VERSION=$(node -e "
  const semver = require('semver');
  const v = '${CURRENT_VERSION}';
  console.log(semver.inc(v, '${PART}'));
")

# Actualizar version.json
node -e "
  const fs = require('fs');
  const file = '${VERSION_FILE}';
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.version = '${NEW_VERSION}';
  fs.writeFileSync(file, JSON.stringify(data) + '\n');
"

# Tag de sub-app
TAG="${APP}/v${NEW_VERSION}"
if [[ -n "$PRE" ]]; then
  TAG="${APP}/v${NEW_VERSION}-${PRE}"
fi

# Commit
if [[ "${DRY_RUN}" -eq 0 && -n "$(git status --porcelain)" ]]; then
  git add "$VERSION_FILE"
  git commit -m "chore(release): ${APP} ${TAG#*/}"
fi

# Tag
git tag "${TAG}"

echo "Done: ${TAG}"
if [[ "${DRY_RUN}" -eq 0 ]]; then
  echo "Next: git push && git push origin ${TAG}   (si el repo tiene un remoto)"
fi
