import { ME } from "@/lib/me/types";
import { OwnRecord } from "../yo/OwnRecord";
import { Record } from "./Record";

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params;
  return memberId === ME ? <OwnRecord /> : <Record memberId={memberId} />;
}
