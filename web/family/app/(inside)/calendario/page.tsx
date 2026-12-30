import { Suspense } from "react";
import { CalendarList } from "./CalendarList";

export default function Page() {
  return <Suspense><CalendarList /></Suspense>;
}
