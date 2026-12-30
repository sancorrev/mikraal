import { saveFile } from "../save-file";
import { signaturesApi } from "./client";

/** Asks for the PDF copy of a signature and hands it to the browser's own «save». `name` never says who it is about. */
export async function saveCopy(signatureId: string, name: string): Promise<void> {
  saveFile(await signaturesApi.copy(signatureId), name);
}
