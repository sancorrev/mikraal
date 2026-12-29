import { BACKEND, call, overview, uuidv7, type Account, type Child, type Family } from "./group";

/**
 * What a family does, through its API, for the tests of the kraal web. Outside both applications, like `group.ts`:
 * neither of them, tests included, names the other's API.
 */

/** The smallest PNG there is: one grey dot. Real, because the server looks inside. */
const PICTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==", "base64");

/** The document of a type, by its name, with whatever the family sees of it. */
export async function documentOf(family: Family, child: Child, typeName: string) {
  const found = (await overview(family, child)).documents.find(({ type }) => type.name === typeName);
  if (!found) throw new Error(`The family has no document called ${typeName}`);
  return found;
}

/** She delivers a document with one page, as the app does: file first, straight to the store, and then the request. */
export async function deliver(family: Family, child: Child, typeName: string, expiresOn?: string): Promise<string> {
  const documentTypeId = (await documentOf(family, child, typeName)).type.id;
  const fileId = uuidv7();
  const upload = await call<{ uploadUrl: string; headers: Record<string, string> }>("POST", `${BACKEND}/v1/family/files`, family.session, {
    id: fileId,
    memberId: child.id,
    documentTypeId,
    mimeType: "image/png",
    size: PICTURE.length,
    name: "pagina-1.png",
  });
  const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: PICTURE });
  if (!stored.ok) throw new Error(`The store: ${stored.status}`);
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/change-requests`, family.session, { id, memberId: child.id, documentTypeId, fileIds: [fileId], expiresOn });
  return id;
}

/** Everything the family receives about her applications, as text: to look for what should never be there. */
export const applicationsSeenBy = async (mother: Account, id: string) =>
  JSON.stringify([
    await call("GET", `${BACKEND}/v1/family/enrollments`, mother.session),
    await call("GET", `${BACKEND}/v1/family/enrollments/${id}`, mother.session),
  ]);

/** What she sees of a child's document, as text: how it is and everything that has happened to it. */
export const documentSeenBy = async (family: Family, child: Child, typeName: string) =>
  JSON.stringify(await family.ask(`/v1/family/children/${child.id}/documents/${(await documentOf(family, child, typeName)).type.id}`));
