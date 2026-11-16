import SummitBoardRoute from "./SummitBoardRoute";
import { SearchParams } from "@/components/SearchParams";

/**
 * Summit — tablero. El estado de filtros y orden vive en la URL
 * (docs/summit/spec/filtering.md R4) y se lee dentro de `<SearchParams>`, que
 * aporta el `<Suspense>` que Next 15 exige
 * (docs/product/spec/search-params-suspense.md).
 */
export default function SummitPage() {
  return (
    <SearchParams>
      <SummitBoardRoute />
    </SearchParams>
  );
}
