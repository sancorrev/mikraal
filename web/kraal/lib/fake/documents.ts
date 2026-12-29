import type { Schemas } from "../api/client";
import { FAKE_SECTIONS } from "./people";

type Review = Schemas["ChangeRequestReview"];
const id = (n: number) => `0193f1a0-0000-7000-8000-0000000d00${String(n).padStart(2, "0")}`;
const file = (n: number, name: string, mimeType: Schemas["DocumentFile"]["mimeType"], size: number): Schemas["DocumentFile"] => ({
  id: id(n),
  name,
  mimeType,
  size,
});

export const HEALTH_CARD = { id: id(80), name: "Tarjeta sanitaria", category: "medical" } as const;
export const IDENTITY = { id: id(81), name: "Documento de identidad", category: "administrative" } as const;

interface Sample {
  n: number;
  member: Review["summary"]["member"];
  documentType: Review["summary"]["documentType"];
  submittedAt: string;
  submittedBy: Schemas["PersonName"];
  submitted: Schemas["DocumentContent"];
  current?: Review["current"];
}

const review = ({ n, member, documentType, submittedAt, submittedBy, submitted, current }: Sample): Review => ({
  summary: {
    id: id(n),
    status: "submitted",
    submittedAt,
    member,
    documentType,
    replacesCurrent: current !== undefined,
    documentStatus: "in-review",
  },
  request: { id: id(n), status: "submitted", submittedAt, submittedBy, submitted },
  current,
  version: 1,
});

/** Invented deliveries: one that replaces an approved version, and two first ones. */
export const fakeReviews = (): Review[] => [
  review({
    n: 1,
    member: { id: id(60), name: "Lucía", surnames: "Herrero", section: FAKE_SECTIONS.troop },
    documentType: HEALTH_CARD,
    submittedAt: "2026-11-01T09:05:00Z",
    submittedBy: { name: "Ana", surnames: "Campos" },
    submitted: {
      files: [file(11, "pagina-1.jpg", "image/jpeg", 482_113), file(12, "tarjeta.pdf", "application/pdf", 96_240)],
      expiresOn: "2031-10-15",
    },
    current: { content: { files: [file(13, "pagina-1.jpg", "image/jpeg", 391_004)], expiresOn: "2026-11-20" }, approvedAt: "2025-10-02T18:10:00Z" },
  }),
  review({
    n: 2,
    member: { id: id(61), name: "Iker", surnames: "Prieto", section: FAKE_SECTIONS.troop },
    documentType: IDENTITY,
    submittedAt: "2026-11-01T18:40:00Z",
    submittedBy: { name: "Beatriz", surnames: "Ramos" },
    submitted: { files: [file(21, "pagina-1.jpg", "image/jpeg", 512_900)] },
  }),
  review({
    n: 3,
    member: { id: id(62), name: "Leo", surnames: "Castillo", section: FAKE_SECTIONS.cubs },
    documentType: HEALTH_CARD,
    submittedAt: "2026-11-02T08:15:00Z",
    submittedBy: { name: "Paula", surnames: "Mena" },
    submitted: { files: [file(31, "tarjeta-sanitaria.pdf", "application/pdf", 120_455)], expiresOn: "2029-05-30" },
  }),
];
