import type { Locale, MessageKey } from "@mikraal/common/i18n";
import type { Translate } from "../health/describe";
import { joinNames } from "../people";
import type { Channel, Preference, Topic } from "./types";

/** «tu ficha» and «tu sección» for whoever only has their own. */
export const topicTitle = (topic: Topic, onlyMe: boolean): MessageKey => (onlyMe && topic === "membership" ? "notifications.topic.membershipMe" : `notifications.topic.${topic}`);
export const topicHelp = (topic: Topic, onlyMe: boolean): MessageKey => (onlyMe && topic === "notices" ? "notifications.topic.noticesHelpMe" : `notifications.topic.${topic}Help`);

const listOf = (t: Translate, locale: Locale, some: readonly Preference[], onlyMe: boolean) => joinNames(locale, some.map((p) => `«${t(topicTitle(p.type, onlyMe))}»`));

/** Only by push. What has nothing on is as the person wants it. */
const onlyPush = (p: Preference) => p.push && !p.email;
export const arrivesByEmail = (preferences: readonly Preference[]) => !preferences.some(onlyPush);

/** Those that were left only for the phone, by name; nothing if everything arrives by email. */
export function withoutEmail(t: Translate, locale: Locale, preferences: readonly Preference[], onlyMe: boolean) {
  const some = preferences.filter(onlyPush);
  return some.length > 0 ? listOf(t, locale, some, onlyMe) : undefined;
}

/** Without push anywhere, the server sends by email what cannot be silenced, whatever was chosen. Only these are lost. */
export function lostWithoutPush(t: Translate, locale: Locale, preferences: readonly Preference[], onlyMe: boolean) {
  const some = preferences.filter((p) => p.canSilence && onlyPush(p));
  return some.length > 0 ? listOf(t, locale, some, onlyMe) : undefined;
}

/** What to say when nothing would be left on, or nothing if it can be. */
export const mustKeep = (next: Preference, touched: Channel): MessageKey | undefined =>
  next.canSilence || next.push || next.email ? undefined : touched === "email" ? "notifications.keepPush" : "notifications.keepEmail";
