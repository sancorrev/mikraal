import { randomUUID } from "node:crypto";
import type { Locale } from "@mikraal/common/i18n";
import type { AccessState } from "../access/types";

/**
 * The fake server's memory: invented accounts and sessions, lost when the server stops.
 * It plays the identity provider and the access module so the screens can be tried end to end.
 * There are no passwords.
 */
interface Account {
  id: string;
  email: string;
  name?: string;
  surnames?: string;
  phone?: string;
  language: Locale;
  terms: { version: string; acceptedAt: string };
}

interface Session {
  stage: AccessState["stage"];
  email?: string;
  /** Where the person was going, until it is told. */
  returnTo?: string;
  /** When the person last went through the provider. */
  signedInAt?: number;
}

export const TERMS = { version: "BORRADOR-2026-12", draft: true, termsUrl: "/condiciones", privacyUrl: "/privacidad" };
const LANGUAGES: readonly Locale[] = ["es-ES", "ca-ES", "ca-ES-valencia", "eu-ES"];

const memory = ((globalThis as { __mikraalFake?: { accounts: Map<string, Account>; sessions: Map<string, Session> } }).__mikraalFake ??= {
  accounts: new Map<string, Account>([
    [
      "carla.molina@example.com",
      {
        id: "0193f1a0-0000-7000-8000-000000000001",
        email: "carla.molina@example.com",
        name: "Carla",
        surnames: "Molina Ruiz",
        phone: "600 000 000",
        language: "es-ES",
        terms: { version: TERMS.version, acceptedAt: "2026-12-01T10:00:00Z" },
      },
    ],
  ]),
  sessions: new Map<string, Session>(),
});

export class Problem extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

const isEmail = (v: unknown): v is string => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;
const isLocale = (v: unknown): v is Locale => LANGUAGES.includes(v as Locale);
const complete = (a: Account) => Boolean(a.name && a.surnames);

export function session(id: string): Session {
  let s = memory.sessions.get(id);
  if (!s) memory.sessions.set(id, (s = { stage: "anonymous" as const }));
  return s;
}

export function endSession(id: string) {
  memory.sessions.delete(id);
}

export function view(s: Session): AccessState {
  const account = s.email ? memory.accounts.get(s.email) : undefined;
  return {
    stage: s.stage,
    email: s.stage === "anonymous" ? undefined : s.email,
    account:
      (s.stage === "details" || s.stage === "signed-in") && account
        ? { id: account.id, name: account.name, surnames: account.surnames, phone: account.phone, language: account.language }
        : undefined,
  };
}

/** As `view`, for whoever asks where to go now: it is told once, already signed in. */
export function viewAndWay(s: Session): AccessState {
  const returnTo = s.stage === "signed-in" ? s.returnTo : undefined;
  if (returnTo) s.returnTo = undefined;
  return { ...view(s), returnTo };
}

const step = (a: Account | undefined) => (!a ? "signup" : complete(a) ? "signed-in" : "details");

/** Leaving for the provider: only a path of the app is kept to come back to. */
export function leave(s: Session, body: Record<string, unknown>) {
  if (typeof body.returnTo === "string" && /^\/(?!\/)[\w/-]*$/.test(body.returnTo)) s.returnTo = body.returnTo;
  return { authorizationUrl: `/simulador/proveedor?intento=${body.intent === "sign-up" ? "crear" : "entrar"}` };
}

/** Back from the provider with the email verified. */
export function signUp(s: Session, body: Record<string, unknown>) {
  if (!isEmail(body.email)) throw new Problem(400, "invalid-data");
  const email = body.email.trim().toLowerCase();
  Object.assign(s, { stage: step(memory.accounts.get(email)), email, signedInAt: Date.now() });
}

export function signIn(s: Session, body: Record<string, unknown>) {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const account = memory.accounts.get(email);
  if (!account) throw new Problem(401, "invalid-credentials");
  Object.assign(s, { stage: step(account), email, signedInAt: Date.now() });
}

/** Being an adult and the terms, in 05. Repeating it leaves the same account. */
export function createAccount(s: Session, body: Record<string, unknown>) {
  if (s.stage === "anonymous" || !s.email) throw new Problem(401, "unauthenticated");
  const { adult, termsVersion, language } = body;
  if (adult !== true) throw new Problem(400, "adulthood-not-confirmed");
  if (termsVersion !== TERMS.version) throw new Problem(400, "terms-outdated");
  if (!memory.accounts.has(s.email)) {
    memory.accounts.set(s.email, {
      id: randomUUID(),
      email: s.email,
      language: isLocale(language) ? language : "es-ES",
      terms: { version: termsVersion as string, acceptedAt: new Date().toISOString() },
    });
  }
  s.stage = step(memory.accounts.get(s.email));
}

export function saveDetails(s: Session, body: Record<string, unknown>): Locale {
  const account = s.email ? memory.accounts.get(s.email) : undefined;
  if ((s.stage !== "details" && s.stage !== "signed-in") || !account) throw new Problem(401, "unauthenticated");
  const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length >= 1 && v.trim().length <= max;
  const { name, surnames, phone, language } = body;
  if (!text(name, 80) || !text(surnames, 120) || !isLocale(language)) throw new Problem(400, "invalid-data");
  if (phone !== undefined && (typeof phone !== "string" || !/^\+?[0-9 ]{9,20}$/.test(phone))) throw new Problem(400, "invalid-data");
  Object.assign(account, { name: (name as string).trim(), surnames: (surnames as string).trim(), phone, language });
  s.stage = "signed-in";
  return language;
}

/** changeMyData: only the fields sent. */
export function changeAccount(id: string | undefined, body: Record<string, unknown>) {
  const s = requireVerified(id);
  const account = memory.accounts.get(s.email ?? "");
  if (!account) throw new Problem(401, "unauthenticated");
  const { name, surnames, phone, language } = account;
  saveDetails(s, { name, surnames, phone, language, ...body });
  return { ...account, dataComplete: complete(account), version: 1 };
}

/** deleteMyAccount: only for whoever has just signed in. Every session of the account goes with it. */
export function deleteAccount(id: string | undefined): string {
  const { email = "", signedInAt = 0 } = requireVerified(id);
  if (Date.now() - signedInAt > 600_000) throw new Problem(403, "sign-in-again-required");
  memory.accounts.delete(email);
  for (const [other, s] of memory.sessions) if (s.email === email) memory.sessions.delete(other);
  return email;
}

/** Searching and enrolling need an account with the email verified, as in the contract. */
export function requireVerified(id: string | undefined): Session {
  const s = id ? memory.sessions.get(id) : undefined;
  if (!s || (s.stage !== "details" && s.stage !== "signed-in")) throw new Problem(401, "unauthenticated");
  return s;
}
