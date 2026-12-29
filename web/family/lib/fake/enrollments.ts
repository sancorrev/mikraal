import { sectionFor } from "@mikraal/common/enrollment";
import type { Enrollment, EnrollmentGuardian, EnrolledMemberData } from "../enrollment/types";
import { FAKE_GROUPS } from "./groups";
import { Problem, requireVerified } from "./server";

/**
 * The fake groups module for applications (package 04): only this account's, in memory, lost when the server
 * stops. Rules as in the contract: idempotent by id, at most 5 open, the section from the round (S45).
 */
interface Stored extends Enrollment {
  owner: string;
}

const memory = ((globalThis as { __mikraalFakeEnrollments?: Map<string, Stored> }).__mikraalFakeEnrollments ??= new Map());

const MAX_OPEN = 5;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TYPES = ["squirrels", "beavers", "cubs", "troop", "ventures", "rovers"] as const;

const text = (v: unknown, max: number) => typeof v === "string" && v.trim().length >= 1 && v.length <= max;
const optional = (v: unknown, check: () => boolean) => v === undefined || check();
const invalid = () => new Problem(400, "invalid-data");

function owner(sessionId: string | undefined) {
  const s = requireVerified(sessionId);
  if (!s.email) throw new Problem(401, "unauthenticated");
  return s.email;
}

function member(v: unknown): EnrolledMemberData {
  if (v === undefined) return {};
  if (!v || typeof v !== "object") throw invalid();
  const { name, surnames, birthDate, siblingsInGroup, ...rest } = v as Record<string, unknown>;
  const ok =
    Object.keys(rest).length === 0 &&
    optional(name, () => text(name, 80)) &&
    optional(surnames, () => text(surnames, 120)) &&
    optional(birthDate, () => typeof birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) &&
    optional(siblingsInGroup, () => typeof siblingsInGroup === "string" && siblingsInGroup.length <= 200);
  if (!ok) throw invalid();
  return v as EnrolledMemberData;
}

function guardians(v: unknown): EnrollmentGuardian[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 4) throw invalid();
  const list = v.map((g: unknown) => {
    if (!g || typeof g !== "object") throw invalid();
    const { name, surnames, relationship, email, isMe, ...rest } = g as Record<string, unknown>;
    const ok =
      Object.keys(rest).length === 0 &&
      text(name, 80) &&
      text(surnames, 120) &&
      typeof isMe === "boolean" &&
      optional(relationship, () => typeof relationship === "string" && relationship.length <= 40) &&
      optional(email, () => typeof email === "string" && email.length <= 254 && EMAIL.test(email));
    if (!ok) throw invalid();
    return g as EnrollmentGuardian;
  });
  if (list.filter((g) => g.isMe).length > 1) throw invalid();
  return list;
}

function withSection(e: Stored): Stored {
  const group = FAKE_GROUPS.find((g) => g.id === e.group.id);
  const year = Number(e.member.birthDate?.slice(0, 4));
  const section = group && year ? sectionFor(group.sections, group.roundName, year) : undefined;
  e.roundName = group?.roundName;
  e.expectedSection = section && group
    ? { id: `0193f1a0-0000-7000-9${TYPES.indexOf(section.type)}00-${group.id.slice(-12)}`, name: section.name, type: section.type }
    : undefined;
  return e;
}

const visible = ({ owner: _, ...e }: Stored): Enrollment => JSON.parse(JSON.stringify(e)) as Enrollment;

function mine(sessionId: string | undefined, id: string): Stored {
  const who = owner(sessionId);
  const e = memory.get(id);
  // Another account's answers as if it did not exist.
  if (!e || e.owner !== who) throw new Problem(404, "not-found");
  return e;
}

/** saveEnrollmentDraft */
export function saveDraft(sessionId: string | undefined, body: Record<string, unknown>): Enrollment {
  const who = owner(sessionId);
  const { id, groupId, linkCode, forWhom, member: m, guardians: g, emergencyContact, memberEmail, ...rest } = body;
  if (Object.keys(rest).length > 0 || typeof id !== "string" || !UUID.test(id) || typeof groupId !== "string") throw invalid();
  if (forWhom !== "child" && forWhom !== "self") throw invalid();
  if (emergencyContact !== undefined || memberEmail !== undefined) {
    // Not asked for by these screens: «for me» comes later.
    throw invalid();
  }
  const data = { member: member(m), guardians: guardians(g) };
  const existing = memory.get(id);
  if (existing && existing.owner !== who) throw new Problem(404, "not-found");
  if (existing && existing.status !== "draft") throw new Problem(409, "transition-not-allowed");
  const group = FAKE_GROUPS.find((x) => x.id === groupId && (x.searchable || (linkCode !== undefined && x.linkCode === linkCode)));
  if (!group) throw new Problem(404, "not-found");
  if (!group.enrollmentOpen) throw new Problem(409, "enrollment-closed");
  if (!existing) {
    const open = [...memory.values()].filter((e) => e.owner === who && ["draft", "submitted", "waitlisted"].includes(e.status));
    if (open.length >= MAX_OPEN) throw new Problem(429, "application-limit-reached");
  }
  const stored: Stored = withSection({
    id,
    owner: who,
    group: { id: group.id, name: group.name },
    forWhom,
    status: "draft",
    ...data,
    version: (existing?.version ?? 0) + 1,
  });
  memory.set(id, stored);
  return visible(stored);
}

/** submitEnrollment */
export function submit(sessionId: string | undefined, id: string): Enrollment {
  const e = mine(sessionId, id);
  if (e.status === "submitted" || e.status === "waitlisted") return visible(e);
  if (e.status !== "draft") throw new Problem(409, "transition-not-allowed");
  const missing = [
    !e.member.name && "member.name",
    !e.member.surnames && "member.surnames",
    !e.member.birthDate && "member.birthDate",
    e.forWhom === "child" && !e.guardians.some((g) => g.isMe) && "guardians",
  ].filter(Boolean);
  if (missing.length > 0) throw new Problem(400, "enrollment-incomplete");
  if (e.forWhom === "self") throw new Problem(409, "not-yet-adult");
  const group = FAKE_GROUPS.find((g) => g.id === e.group.id);
  if (!group?.enrollmentOpen) throw new Problem(409, "enrollment-closed");
  withSection(e);
  const now = new Date().toISOString();
  e.submittedAt = now;
  if (e.expectedSection) e.status = "submitted";
  else Object.assign(e, { status: "waitlisted", waitlistedSince: now });
  e.version++;
  return visible(e);
}

/** viewMyEnrollment */
export const view = (sessionId: string | undefined, id: string) => visible(mine(sessionId, id));

/** listMyEnrollments */
export function list(sessionId: string | undefined) {
  const who = owner(sessionId);
  return { enrollments: [...memory.values()].filter((e) => e.owner === who).map(visible) };
}
