import { activityPlace, CALENDAR } from "../activities/places";
import { homeApi } from "../home/client";
import { pendingPlace } from "../home/describe";
import { announcementPlace, noticePlace, NOTICES } from "../notices/places";
import { paymentPlace, PAYMENTS } from "../payments/places";
import { PRIVACY } from "../privacy/places";
import { RENEWAL } from "../renewal/places";
import { everybody } from "../whose";

/** Where the service worker leaves what a notification is about, after `#`: it never reaches a server. */
export const OPEN = "/abrir";

const SCREENS = ["home", "notice", "announcement", "enrollment", "child", "document", "signature", "update-period", "renewal", "activity", "payments", "payment", "privacy"] as const;
type Screen = (typeof SCREENS)[number];
export interface Opened {
  screen: Screen;
  groupId?: string;
  referenceId?: string;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isScreen = (v: string | null): v is Screen => (SCREENS as readonly (string | null)[]).includes(v);

/** What comes in the address is only looked at: a screen we know and ids. Anything else is the home. */
export function readOpened(hash: string): Opened {
  const said = new URLSearchParams(hash.replace(/^#/, ""));
  const screen = said.get("screen");
  const id = (name: string) => {
    const value = said.get(name) ?? "";
    return UUID.test(value) ? value : undefined;
  };
  return { screen: isScreen(screen) ? screen : "home", groupId: id("groupId"), referenceId: id("referenceId") };
}

const HOME = "/inicio";

/** The document or the text, among what is still to be done: the notification does not say whose it is. */
async function toDo(typeId: string) {
  const { pending } = await homeApi.view();
  const item = pending.items.find(({ target }) => target.referenceId === typeId && (target.screen === "document" || target.screen === "signature"));
  return item ? pendingPlace(item) : HOME;
}

const recordOf = async (memberId: string) => {
  const person = (await everybody()).find((p) => p.id === memberId);
  return person ? `/familia/${person.place}` : "/familia";
};

/** The screen of each one, all of them of the app. */
export async function placeOf({ screen, referenceId: id }: Opened): Promise<string> {
  switch (screen) {
    case "renewal":
      return RENEWAL;
    case "notice":
      return id ? noticePlace(id) : NOTICES;
    case "announcement":
      return id ? announcementPlace(id) : NOTICES;
    // It opens the activity, that says what is asked: a notification says it to every guardian, and not all can sign.
    case "activity":
      return id ? activityPlace(id) : CALENDAR;
    case "payments":
      return PAYMENTS;
    case "payment":
      return id ? paymentPlace(id) : PAYMENTS;
    case "privacy":
      return PRIVACY;
    case "enrollment":
      return id ? `/solicitud/seguir/${id}` : HOME;
    case "update-period":
      return id ? `/revisar/${id}` : HOME;
    case "child":
      return id ? recordOf(id) : "/familia";
    case "document":
    case "signature":
      return id ? toDo(id) : HOME;
    default:
      return HOME;
  }
}
