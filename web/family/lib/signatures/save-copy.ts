import { signaturesApi } from "./client";

/** Asks for the PDF copy of a signature and hands it to the browser's own «save». `name` never says who it is about. */
export async function saveCopy(signatureId: string, name: string): Promise<void> {
  const address = URL.createObjectURL(await signaturesApi.copy(signatureId));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // The browser has to start reading it before it is let go.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
