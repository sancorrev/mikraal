import { ApiError } from "../http";

/** What the server accepts (S54). It checks again: this only helps before sending. */
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_PAGES = 10;
export const ACCEPTED = "image/*,application/pdf";
/** Enough to read the small print of a card, and well under the limit. */
const MAX_SIDE = 3000;

export type PageType = "application/pdf" | "image/jpeg" | "image/png";

const AS_IT_IS: readonly string[] = ["image/jpeg", "image/png"];

/** The same photo as JPEG: for the iPhone's HEIC, which the server does not take, and for photos over the limit. */
async function asJpeg(file: Blob): Promise<Blob> {
  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ApiError("file-type-not-allowed", 0);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext("2d")?.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  canvas.width = canvas.height = 0;
  if (!jpeg) throw new ApiError("file-type-not-allowed", 0);
  return jpeg;
}

/** Leaves a chosen file as the server takes it, or says why it cannot. It never leaves the memory. */
export async function preparePage(file: File): Promise<{ blob: Blob; mimeType: PageType }> {
  if (file.size === 0) throw new ApiError("file-empty", 0);
  if (file.type === "application/pdf") {
    if (file.size > MAX_BYTES) throw new ApiError("file-too-large", 0);
    return { blob: file, mimeType: file.type };
  }
  if (AS_IT_IS.includes(file.type) && file.size <= MAX_BYTES) return { blob: file, mimeType: file.type as PageType };
  const jpeg = await asJpeg(file);
  if (jpeg.size > MAX_BYTES) throw new ApiError("file-too-large", 0);
  return { blob: jpeg, mimeType: "image/jpeg" };
}
