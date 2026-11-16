import CardPanel from "../../../CardPanel";
import { loadCardDetail, loadSourceDocuments } from "../../../loadCardDetail";

type Params = { params: Promise<{ id: string }> };

/**
 * Ruta interceptora: abrir una card desde el tablero mantiene el tablero montado
 * detrás del panel (card-detail.md R1, technical.md §5).
 */
export default async function InterceptedCardPage({ params }: Params) {
  const { id } = await params;
  const [card, sourceOptions] = await Promise.all([
    loadCardDetail(id),
    loadSourceDocuments(),
  ]);
  return (
    <CardPanel card={card} cardId={id} sourceOptions={sourceOptions} intercepted />
  );
}
