import { todayIn } from "../dates";
import { FAKE_GROUP } from "./people";

/** The day it is for the fake server, to always draw the same pictures. Without it, the real one. */
export const DAY_COOKIE = "mikraal-kraal-day";
export const parseDay = (value: string | undefined) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T10:00:00Z`) : undefined);

let fixed: Date | undefined;

/** Works out an answer as if it were that moment. It is done in one go: no other answer gets in between. */
export function answeredAt<T>(moment: Date | undefined, work: () => T): T {
  fixed = moment;
  try {
    return work();
  } finally {
    fixed = undefined;
  }
}

export const instant = () => fixed ?? new Date();
export const now = () => instant().toISOString();
/** The group's. */
export const today = () => todayIn(FAKE_GROUP.timeZone, instant());
