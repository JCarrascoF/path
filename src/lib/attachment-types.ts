export type AttachmentEntityType = "haze" | "document" | "card";

export type AttachmentItem = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url: string;
  hazeId: string | null;
  documentId: string | null;
  cardId: string | null;
  createdAt: string;
};
