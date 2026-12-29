import { randomUUID } from "node:crypto";
import type { Locale } from "@mikraal/common/i18n";
import type { AccessState } from "../access/types";
import { FAKE_CODE } from "./scenario";

/**
 * The fake server's memory: invented accounts and sessions, lost when the server stops.
 * It plays the identity provider and the access module so the screens can be tried end to end.
 * It never receives a password.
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
  pending?: { adult: boolean; termsVersion: string; language: Locale };
  resendAt?: number;
  codeFailures: number;
  signInFailures: number;
}

export const TERMS = { version: "BORRADOR-2026-12", draft: true, termsUrl: "/condiciones", privacyUrl: "/privacidad" };
const RESEND_SECONDS = 45;
const MAX_FAILURES = 5;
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
  if (!s) memory.sessions.set(id, (s = { stage: "anonymous" as const, codeFailures: 0, signInFailures: 0 }));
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
    resendAvailableAt: s.stage === "verifying" && s.resendAt ? new Date(s.resendAt).toISOString() : undefined,
    account:
      (s.stage === "details" || s.stage === "signed-in") && account
        ? { id: account.id, name: account.name, surnames: account.surnames, phone: account.phone, language: account.language }
        : undefined,
  };
}

export function signUp(s: Session, body: Record<string, unknown>) {
  const { email, adult, termsVersion, language } = body;
  if (!isEmail(email)) throw new Problem(400, "invalid-data");
  if (adult !== true) throw new Problem(400, "adulthood-not-confirmed");
  if (termsVersion !== TERMS.version) throw new Problem(400, "terms-outdated");
  // Whether the address already has an account is never told: the answer is the same.
  Object.assign(s, {
    stage: "verifying",
    email: email.trim().toLowerCase(),
    pending: { adult, termsVersion, language: isLocale(language) ? language : "es-ES" },
    resendAt: Date.now() + RESEND_SECONDS * 1000,
    codeFailures: 0,
  });
}

export function verify(s: Session, body: Record<string, unknown>) {
  if (s.stage !== "verifying" || !s.email || !s.pending) throw new Problem(409, "wrong-step");
  if (s.codeFailures >= MAX_FAILURES) throw new Problem(429, "too-many-attempts");
  if (body.code !== FAKE_CODE) {
    s.codeFailures++;
    throw new Problem(400, "invalid-code");
  }
  // completeRegistration: idempotent, returns the account that already exists.
  let account = memory.accounts.get(s.email);
  if (!account) {
    account = {
      id: randomUUID(),
      email: s.email,
      language: s.pending.language,
      terms: { version: s.pending.termsVersion, acceptedAt: new Date().toISOString() },
    };
    memory.accounts.set(s.email, account);
  }
  Object.assign(s, { stage: complete(account) ? "signed-in" : "details", pending: undefined, resendAt: undefined });
}

export function resend(s: Session) {
  if (s.stage !== "verifying") throw new Problem(409, "wrong-step");
  if (s.resendAt && Date.now() < s.resendAt) throw new Problem(429, "too-soon");
  s.resendAt = Date.now() + RESEND_SECONDS * 1000;
}

export function signIn(s: Session, body: Record<string, unknown>) {
  if (s.signInFailures >= MAX_FAILURES) throw new Problem(429, "too-many-attempts");
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const account = memory.accounts.get(email);
  if (!account) {
    s.signInFailures++;
    // The same answer whether the address or the password is wrong.
    throw new Problem(401, "invalid-credentials");
  }
  Object.assign(s, { stage: complete(account) ? "signed-in" : "details", email, signInFailures: 0 });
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

/** Searching and enrolling need an account with the email verified, as in the contract. */
export function requireVerified(id: string | undefined): Session {
  const s = id ? memory.sessions.get(id) : undefined;
  if (!s || (s.stage !== "details" && s.stage !== "signed-in")) throw new Problem(401, "unauthenticated");
  return s;
}
