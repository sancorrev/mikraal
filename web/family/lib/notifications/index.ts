import { FAKE_DATA } from "../config";
import { fakeBrowser } from "../fake/browser";
import { webBrowser } from "./browser";
import { devicesApi } from "./client";
import { phoneWith, type Shelf } from "./phone";

/** Without storage, as in some private windows, nothing is remembered. */
const shelf = (key: string): Shelf => ({
  get: () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (value) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // It will be asked again.
    }
  },
});

export const phone = phoneWith(FAKE_DATA ? fakeBrowser : webBrowser(), devicesApi, shelf("mikraal-phone"));

const asked = shelf("mikraal-notices-asked");
/** 34 is shown on its own only once on this phone, whatever is answered. */
export const wasAsked = () => asked.get() !== null;
export const nowAsked = () => asked.set("1");
