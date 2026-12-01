import type { ReactNode } from "react";
import { SearchParams } from "@/components/SearchParams";
import SummitBoardRoute from "../../SummitBoardRoute";
import CardPanel from "../../CardPanel";
import { loadBoardColumns, loadCardDetail, loadSourceDocuments } from "../../loadCardDetail";

type Params = { params: Promise<{ id: string }> };

/**
 * Acceso directo a `/summit/card/:id` (card-detail.md R3): el tablero se carga
 * igualmente y el panel se abre encima. El tablero se monta dentro de
 * `<SearchParams>` porque su estado vive en la URL (filtering.md R4).
 */
export default async function CardPage({ params }: Params) {
  const { id } = await params;
  const [card, sourceOptions, columns] = await Promise.all([
    loadCardDetail(id),
    loadSourceDocuments(),
    loadBoardColumns(),
  ]);
  const board: ReactNode = (
    <SearchParams>
      <SummitBoardRoute />
    </SearchParams>
  );
  return (
    <>
      {board}
      <CardPanel card={card} cardId={id} sourceOptions={sourceOptions} columns={columns} />
    </>
  );
}
