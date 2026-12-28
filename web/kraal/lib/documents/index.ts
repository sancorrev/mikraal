import { api, openLink } from "../api";
import { apiDocuments, apiFileOpener } from "./api-source";
import type { DocumentDesk, OpenFile } from "./types";

export const documents: DocumentDesk = apiDocuments(api);
export const openFile: OpenFile = apiFileOpener(api, openLink);
