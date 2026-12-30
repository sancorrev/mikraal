import { calendarLink, createCalendarLink, revokeCalendarLink } from "@/lib/fake/family/activities";
import { fake } from "@/lib/fake/route";

export const GET = (request: Request) => fake(request, calendarLink);
export const POST = (request: Request) => fake(request, (session) => createCalendarLink(session, "https://app.mikraal.example"));
export const DELETE = (request: Request) => fake(request, revokeCalendarLink);
