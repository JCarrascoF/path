-- Case-insensitive uniqueness on Tag.name (technical.md §2).
-- The app also normalizes tag names to lowercase in src/app/api/tags/route.ts,
-- so this index is defensive protection against raw SQL or future writers.
CREATE UNIQUE INDEX tag_name_lower ON "tags" (LOWER("name"));
