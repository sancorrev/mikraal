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

/** She asks to change some of a child's data. What she had in front is what the record says now. */
export async function askDataChange(family: Family, child: Child, value: Record<string, unknown>, before: Record<string, unknown> = {}): Promise<string> {
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/children/${child.id}/data-change-requests`, family.session, { id, fields: Object.keys(value), before, value });
  return id;
}

export const dataChangesSeenBy = async (family: Family, child: Child) =>
  JSON.stringify(await family.ask(`/v1/family/children/${child.id}/data-change-requests`));

interface HealthSeen {
  declaration: { version: string; language: string; wording: string; sha256: string };
  approved?: { content: unknown };
  lastResolution?: { status: string; familyMessage?: string };
}
/** Her own reading: it leaves no trace, it is her record. */
export const healthSeenBy = (family: Family, child: Child) => family.ask<HealthSeen>(`/v1/family/children/${child.id}/health`);

/** A record with one medicine, invented, and the rest without an answer. */
export const oneMedicine = (name: string, dose: string) => ({
  allergies: { answer: "no", items: [] },
  medication: { answer: "yes", items: [{ name, dose, carriesIt: false }] },
  diet: { answer: "unanswered" },
  conditions: { answer: "unanswered" },
  observations: { answer: "unanswered" },
  emergencyContacts: [],
});

/** She sends the health record, signing the declaration she has just been shown. */
export async function sendHealth(family: Family, child: Child, content: unknown): Promise<string> {
  const { version, language, wording, sha256 } = (await healthSeenBy(family, child)).declaration;
  const id = uuidv7();
  await call("POST", `${BACKEND}/v1/family/children/${child.id}/health/change-requests`, family.session, { id, content, declaration: { version, language, wording, sha256 } });
  return id;
}

/** Who has opened a child's health, as the family sees it. */
export const openingsSeenBy = async (family: Family, child: Child) =>
  (await family.ask<{ accesses: { name: string; position: string }[] }>(`/v1/family/children/${child.id}/health/accesses`)).accesses;

/** She answers a review: everything is the same. Whoever has not filled in the health has to open it first, as in the app. */
export async function confirmPeriod(family: Family, periodId: string) {
  for (const child of family.children) await healthSeenBy(family, child);
  await call("POST", `${BACKEND}/v1/family/update-periods/${periodId}/confirm`, family.session, {
    id: uuidv7(),
    confirmations: family.children.map(({ id }) => ({
      memberId: id,
      blocks: { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "unchanged" },
    })),
  });
}

interface Signable {
  versionId: string;
  version: number;
  language: string;
  wording: string;
  text: string;
  sha256: string;
}
/** The text of a document she is asked to sign, as the app shows it to her. */
export const textSeenBy = async (family: Family, child: Child, typeName: string) =>
  family.ask<Signable>(`/v1/family/documents/${(await documentOf(family, child, typeName)).type.id}/text?memberId=${child.id}`);

/** She reads it and signs it; what asks for a yes or a no, with her answer. */
export async function sign(family: Family, child: Child, typeName: string, answer?: "yes" | "no") {
  const { versionId, language, wording, sha256 } = await textSeenBy(family, child, typeName);
  await call("POST", `${BACKEND}/v1/family/signatures`, family.session, { versionId, language, wording, sha256, items: [{ id: uuidv7(), memberId: child.id, answer }] });
}

interface PublicGroup {
  name: string;
  enrollmentOpen: boolean;
}
/** She opens the link of a group. It fails if it is no longer the one that works. */
export const groupBehind = ({ session }: Account, url: string) => call<PublicGroup>("GET", `${BACKEND}/v1/family/links/${url.split("/").at(-1)}`, session);

/** The groups she finds in the app. */
export const groupsFound = async ({ session }: Account, text: string) =>
  (await call<{ groups: PublicGroup[] }>("GET", `${BACKEND}/v1/family/groups?text=${encodeURIComponent(text)}`, session)).groups;

/** She signs a child up for an activity, with the authorization she has just been shown. */
export async function signUpFor(family: Family, child: Child, activityId: string) {
  const at = `/v1/family/activities/${activityId}`;
  const { versionId, language, wording, sha256 } = await family.ask<Signable>(`${at}/authorization?memberId=${child.id}`);
  await call("POST", `${BACKEND}${at}/signups`, family.session, { versionId, language, wording, sha256, items: [{ id: uuidv7(), memberId: child.id }] });
}

/** With no places left, she asks to wait for one. */
export const waitFor = async (family: Family, child: Child, activityId: string) =>
  call("POST", `${BACKEND}/v1/family/activities/${activityId}/waitlist`, family.session, { id: uuidv7(), memberId: child.id });

/** How a child's sign-up is, as the family sees it. */
export const signupSeenBy = async (family: Family, activityId: string) =>
  (await family.ask<{ status: string; members: { signup?: { status: string; authorization?: string } }[] }>(`/v1/family/activities/${activityId}`));

/** The mother of a family sends a photo of her transfer. */
export async function sendProof({ session }: Family, paymentId: string, alsoPays: string[] = []) {
  const id = uuidv7();
  const proofs = `${BACKEND}/v1/family/payments/${paymentId}/proofs`;
  const upload = await call<{ uploadUrl: string; headers: Record<string, string> }>("POST", proofs, session, { id, name: "transfer.png", mimeType: "image/png", size: PICTURE.length, alsoPays });
  const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: PICTURE });
  if (!stored.ok) throw new Error(`The file store: ${stored.status}`);
  await call("POST", `${proofs}/${id}/send`, session);
}

const toPay = async (family: Family) =>
  (await family.ask<{ toPay: { id: string; title: string; amountCents: number }[] }>("/v1/family/payments")).toPay;
/** Every part still to be paid of what is called so, the soonest first. */
export const partsCalled = async (family: Family, title: string) => (await toPay(family)).filter((payment) => payment.title === title).map(({ id }) => id);
/** The mother orders so many of the last item of a form, the one without sizes. */
export async function orderFor(family: Family, child: Child, formId: string, quantity: number) {
  const at = `/v1/family/order-forms/${formId}`;
  const item = (await family.ask<{ items: { id: string; priceCents: number }[] }>(at)).items.at(-1)!;
  await call("POST", `${BACKEND}${at}/orders`, family.session, { id: uuidv7(), memberId: child.id, lines: [{ itemId: item.id, quantity }], totalCents: quantity * item.priceCents });
}
/** What the family still has to pay, by name. */
export const toPaySeenBy = async (family: Family) => (await toPay(family)).map(({ title, amountCents }) => [title, amountCents]);
export async function paymentCalled(family: Family, title: string): Promise<string> {
  const found = (await toPay(family)).find((payment) => payment.title === title);
  if (!found) throw new Error(`The family has nothing to pay called ${title}`);
  return found.id;
}

interface Renewing {
  renewal: { deadline: string; members: { member: { id: string }; version: number }[] };
}
/** She says, in the open renewal, that one of her children does not go on. */
export async function sayNotContinuing(family: Family, child: Child) {
  const { renewal } = await family.ask<Renewing>("/v1/family/renewal");
  const { version } = renewal.members.find(({ member }) => member.id === child.id)!;
  await call("PUT", `${BACKEND}/v1/family/renewal/members/${child.id}`, family.session, { version, step: "decision", answer: "not-continuing" });
}

export const renewalDeadlineSeenBy = async (family: Family) => (await family.ask<Renewing>("/v1/family/renewal")).renewal.deadline;

/** What the board and the notices say to a family, as text. */
export const boardSeenBy = async (family: Family) =>
  JSON.stringify([await family.ask("/v1/family/announcements"), await family.ask("/v1/family/notices")]);
