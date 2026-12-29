import { ROUTES } from "../navigation/routes";

/** Where each type lives. Its id and the number of a version: nothing else goes in an address. */
export const NEW_TYPE = `${ROUTES.documents}/nuevo` as const;
export const typeHref = (id: string) => `${ROUTES.documents}/${id}`;
export const editTypeHref = (id: string) => `${typeHref(id)}/editar`;
export const writeTextHref = (id: string) => `${typeHref(id)}/texto`;
export const versionHref = (id: string, version: number) => `${typeHref(id)}/versiones/${version}`;
