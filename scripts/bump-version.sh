#!/usr/bin/env bash
# bump-version [major|minor|patch] [--pre=<label>] [--dry-run]
#
# Actualiza package.json, crea commit y tag git vX.Y.Z. No hace git push.
# Default: minor.
#
# Uso:
#   npm run bump-version                    # minor app (0.1.0 -> 0.2.0)
#   npm run bump-version -- --patch         # patch app (0.1.0 -> 0.1.1)
#   npm run bump-version -- --major         # major app (0.1.0 -> 1.0.0)
#   npm run bump-version -- --minor --pre=beta.1  # v0.2.0-beta.1
#   npm run bump-version -- --dry-run       # actualiza version + tag, NO hace commit ni push
set -euo pipefail

PART="minor"
PRE=""
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --patch)   PART="patch" ;;
    --major)   PART="major" ;;
    --minor)   PART="minor" ;;
    --pre=*)   PRE="${arg#--pre=}" ;;
    --dry-run) DRY_RUN=1 ;;
    *) echo "ERROR: argumento no válido: $arg (usa --major|--minor|--patch|--pre=<label>|--dry-run)"; exit 1 ;;
  esac
done

# 1. Actualiza package.json (version only, no git tag)
npm version "$PART" --no-git-tag-version
NEW_VERSION=$(node -p "require('./package.json').version")

# 2. Tag (con sufijo si --pre)
if [[ -n "$PRE" ]]; then
  PRE_NUM=$(node -e "
    const semver = require('semver');
    const v = '${NEW_VERSION}';
    const base = semver.major(v) + '.' + semver.minor(v) + '.' + semver.patch(v);
    console.log(base + '-' + '${PRE}');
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
