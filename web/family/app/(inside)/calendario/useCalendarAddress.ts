"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { isDay } from "@/lib/activities/days";

/**
 * Whose calendar and which day, kept in the address: opening an activity and coming back leaves it as it was, and going
 * from the list to the month keeps the person. Only an opaque id and a date.
 */
export function useCalendarAddress() {
  const query = useSearchParams();
  const person = query.get("persona") ?? undefined;
  const day = query.get("dia");
  const of = useCallback((place: string, changes: { person?: string; day?: string }) => {
    const next = new URLSearchParams();
    if (changes.person) next.set("persona", changes.person);
    if (changes.day) next.set("dia", changes.day);
    const said = next.toString();
    return said ? `${place}?${said}` : place;
  }, []);
  /** On the same screen: it does not add a page to go back to. */
  const put = useCallback((place: string, changes: { person?: string; day?: string }) => window.history.replaceState(null, "", of(place, changes)), [of]);
  return { person, day: isDay(day) ? day : undefined, of, put };
}
