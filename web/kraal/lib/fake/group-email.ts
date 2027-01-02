import type { Schemas } from "../api/client";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE } from "./people";

type Mailbox = Schemas["EmailAccount"];

/** The one that is waiting for the provider, and how the group's is. */
export interface FakeMailbox {
  account: Mailbox;
  waiting?: { state: string; provider: Schemas["EmailProvider"] };
}
export const fakeMailbox = (): FakeMailbox => ({ account: { status: "none", providers: ["google", "microsoft"] } });

const mailboxOf = ({ persona, world }: FakeRequest) => {
  if (!FAKE_PEOPLE[persona].reach.mailbox) throw new FakeProblem(403, "forbidden");
  return world.mailbox;
};

const current: Operation = (request) => ok<Mailbox>(mailboxOf(request).account);

/** There is no provider here: it goes straight to where it would send people back to. */
const connect: Operation = (request) => {
  const mailbox = mailboxOf(request);
  const { provider } = request.body as Schemas["EmailAccountRequest"];
  mailbox.waiting = { state: crypto.randomUUID(), provider };
  return ok<Schemas["EmailAccountAuthorization"]>({
    authorizationUrl: `${request.origin}/ajustes/correo?code=invented&state=${mailbox.waiting.state}`,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });
};

const complete: Operation = (request) => {
  const mailbox = mailboxOf(request);
  const { waiting, account } = mailbox;
  if (!waiting || waiting.state !== (request.body as Schemas["EmailAccountCompletion"]).state) throw new FakeProblem(409, "email-connection-expired");
  mailbox.waiting = undefined;
  mailbox.account = { status: "connected", provider: waiting.provider, address: "familias@brezo214.example", connectedAt: now(), providers: account.providers };
  return ok(mailbox.account);
};

const disconnect: Operation = (request) => {
  const mailbox = mailboxOf(request);
  mailbox.account = { status: "none", providers: mailbox.account.providers };
  return { status: 204 };
};

export const mailboxOperations: Operations = {
  "GET /v1/kraal/email-account": current,
  "DELETE /v1/kraal/email-account": disconnect,
  "POST /v1/kraal/email-account/connect": connect,
  "POST /v1/kraal/email-account/complete": complete,
};
