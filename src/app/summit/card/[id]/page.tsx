import Board from "../../Board";
import CardPanel from "../../CardPanel";
import { loadCardDetail, loadSourceDocuments } from "../../loadCardDetail";

type Params = { params: Promise<{ id: string }> };

/**
 * Acceso directo a `/summit/card/:id` (card-detail.md R3): el tablero se carga
 * igualmente y el panel se abre encima.
 */
export default async function CardPage({ params }: Params) {
  const { id } = await params;
  const [card, sourceOptions] = await Promise.all([
    loadCardDetail(id),
    loadSourceDocuments(),
  ]);
  return (
    <>
      <Board />
      <CardPanel card={card} cardId={id} sourceOptions={sourceOptions} />
    </>
  );
}
