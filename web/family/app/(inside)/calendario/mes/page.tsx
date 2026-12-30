import { Suspense } from "react";
import { CalendarMonth } from "./CalendarMonth";

export default function Page() {
  return <Suspense><CalendarMonth /></Suspense>;
}
