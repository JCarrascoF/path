import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ImportDeclaration[source.value='next/navigation'] ImportSpecifier[imported.name='useSearchParams']",
          message:
            "Do not import useSearchParams from next/navigation: use <SearchParams> + useSearchParam from @/components/SearchParams (docs/product/spec/search-params-suspense.md R5).",
        },
      ],
    },
  },
];

export default eslintConfig;
