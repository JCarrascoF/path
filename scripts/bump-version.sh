#!/usr/bin/env bash
# bump-version [major|minor|patch] [--dry-run]
#
# Actualiza package.json, crea tag git. No hace git push.
# Default: minor.
#
# Uso:
#   npm run bump-version              # minor  (0.1.0 -> 0.2.0)
#   npm run bump-version -- --patch   # patch  (0.1.0 -> 0.1.1)
#   npm run bump-version -- --major   # major  (0.1.0 -> 1.0.0)
#   npm run bump-version -- --dry-run # actualiza package.json + tag, NO hace push
set -euo pipefail

PART="minor"
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --patch)   PART="patch" ;;
    --major)   PART="major" ;;
    --minor)   PART="minor" ;;
    --dry-run) DRY_RUN=1 ;;
    *) echo "ERROR: argumento no válido: $arg (usa major|minor|patch|--dry-run)"; exit 1 ;;
  esac
done

# 1. Actualiza package.json (version only, no git tag)
npm version "$PART" --no-git-tag-version
NEW_VERSION=$(node -p "require('./package.json').version")
TAG="v${NEW_VERSION}"

# 2. Commit (si el working tree está limpio; en dry-run el commit es opcional)
if [[ -z "$(git status --porcelain)" ]]; then
  FILES_TO_ADD="package.json"
  [[ -f package-lock.json ]] && FILES_TO_ADD="$FILES_TO_ADD package-lock.json"
  git add $FILES_TO_ADD
  git commit -m "chore(release): ${TAG}"
fi

# 3. Tag
git tag "${TAG}"

echo "Done: ${TAG}"
if [[ "${DRY_RUN}" -eq 0 ]]; then
  echo "Next: git push && git push origin ${TAG}   (si el repo tiene un remoto)"
fi
