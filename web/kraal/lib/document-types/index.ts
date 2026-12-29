import { api } from "../api";
import { apiDocumentTypes } from "./api-source";
import type { DocumentTypeDesk } from "./types";

export const documentTypes: DocumentTypeDesk = apiDocumentTypes(api);
