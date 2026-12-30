import { familyApi } from "../family-api";
import type { ShownText } from "../signatures/types";
import type { Activities, ActivityAuthorization, CalendarLink, CalendarLinks, FamilyActivity, FamilyCalendar, NewCalendarLink, Signup } from "./types";

const activity = (id: string) => `/v1/family/activities/${encodeURIComponent(id)}`;
const signup = (id: string) => `/v1/family/activity-signups/${encodeURIComponent(id)}`;
const exactly = ({ versionId, language, wording, sha256 }: ShownText): ShownText => ({ versionId, language, wording, sha256 });

/** viewMyCalendar, viewMyActivity and what a family answers to an activity, as in the contract. */
export const activitiesApi: Activities = {
  calendar: ({ from, to, memberId }) => familyApi<FamilyCalendar>("GET", `/v1/family/calendar?${new URLSearchParams({ from, to, ...(memberId ? { memberId } : {}) })}`),
  view: (id) => familyApi<FamilyActivity>("GET", activity(id)),
  authorization: (id, memberId, language) =>
    familyApi<ActivityAuthorization>("GET", `${activity(id)}/authorization?${new URLSearchParams({ memberId })}`, undefined, { "Accept-Language": language }),
  signUp: (id, shown, items) => familyApi<{ signups: Signup[] }>("POST", `${activity(id)}/signups`, { ...exactly(shown), items }).then((r) => r.signups),
  joinWaitlist: (id, item) => familyApi<Signup>("POST", `${activity(id)}/waitlist`, item),
  authorize: (signupId, shown, signatureId) => familyApi<Signup>("POST", `${signup(signupId)}/authorization`, { id: signatureId, ...exactly(shown) }),
  cancel: (signupId) => familyApi<Signup>("POST", `${signup(signupId)}/cancel`),
};

const LINK = "/v1/family/calendar-link";
export const calendarLinkApi: CalendarLinks = {
  view: () => familyApi<CalendarLink>("GET", LINK),
  create: () => familyApi<NewCalendarLink>("POST", LINK),
  revoke: () => familyApi<void>("DELETE", LINK),
};
