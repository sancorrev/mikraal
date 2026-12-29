import type { Schemas } from "../api/client";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_GROUP, FAKE_PEOPLE } from "./people";

/** What the group decides. The places are with the rest of its sections (`World.occupancy`). */
export type FakeSettings = Pick<Schemas["GroupSettings"], "askSchool" | "visibility" | "enrollmentOpen" | "link">;

const linkOf = (code: string, createdAt: string): FakeSettings["link"] => ({ code, url: `https://familias.example.com/enlaces/${code}`, createdAt });

export const fakeSettings = (): FakeSettings => ({
  askSchool: true,
  visibility: "searchable",
  enrollmentOpen: true,
  link: linkOf("codigo-inventado-1", "2026-09-10T16:00:00Z"),
});

const AGES: Readonly<Record<string, [number, number]>> = { beavers: [6, 7], cubs: [8, 11], troop: [12, 14], rovers: [17, 21] };

/** mikraal has not checked it yet: it cannot be found nor take anybody in. */
const isVerified = ({ scenario }: FakeRequest) => scenario !== "unverified-group";

function requireCoordination({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].destinations.includes("settings")) throw new FakeProblem(403, "forbidden");
}

function view(request: FakeRequest) {
  const { settings, occupancy } = request.world;
  const verified = isVerified(request);
  const enrollmentOpen = verified && settings.enrollmentOpen;
  return ok<Schemas["GroupSettings"]>({
    ...settings,
    verified,
    visibility: verified ? settings.visibility : "link_only",
    enrollmentOpen,
    sections: occupancy,
    preview: {
      id: FAKE_GROUP.id,
      name: FAKE_GROUP.name,
      town: "Alcalá de Henares",
      enrollmentOpen,
      roundName: FAKE_GROUP.round.name,
      sections: occupancy.map(({ section: { name, type } }) => ({ name, type, minAge: AGES[type]![0], maxAge: AGES[type]![1] })),
    },
  });
}

/** In `overtaken`, a colleague has closed the enrollment and renewed the link just after this person loaded the page. */
const current: Operation = (request) => {
  requireCoordination(request);
  const answer = view(request);
  const { settings, wasOvertaken } = request.world;
  if (request.scenario === "overtaken" && !wasOvertaken) {
    request.world.wasOvertaken = true;
    request.world.settings = { ...settings, enrollmentOpen: false, link: linkOf("codigo-inventado-2", now()) };
  }
  return { body: structuredClone(answer.body) };
};

const change: Operation = (request) => {
  requireCoordination(request);
  const { visibility, enrollmentOpen, askSchool, capacities = [] } = request.body as Schemas["SettingsChange"];
  const { settings, occupancy } = request.world;
  if (!isVerified(request) && (visibility === "searchable" || enrollmentOpen)) throw new FakeProblem(409, "group-not-verified");
  Object.assign(settings, { visibility, enrollmentOpen, askSchool: askSchool ?? settings.askSchool });
  for (const { sectionId, capacity } of capacities) {
    const place = occupancy.find(({ section }) => section.id === sectionId);
    if (!place) throw new FakeProblem(404, "not-found");
    place.capacity = capacity;
  }
  return view(request);
};

let renewed = 2;
const renewLink: Operation = (request) => {
  requireCoordination(request);
  request.world.settings.link = linkOf(`codigo-inventado-${++renewed}`, now());
  return view(request);
};

export const settingsOperations: Operations = {
  "GET /v1/kraal/settings": current,
  "PUT /v1/kraal/settings": change,
  "POST /v1/kraal/settings/link": renewLink,
};
