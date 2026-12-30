import { todayIn } from "@/lib/dates";
import { useFrame } from "./FrameContext";

/** The day it is in the group, not where this browser is. */
export const useToday = () => todayIn(useFrame().workspace.group.timeZone);
