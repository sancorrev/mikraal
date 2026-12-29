import type { Enrollment } from "@/lib/enrollments/types";

/** What each answer to an application needs, whichever it is. */
export interface EnrollmentDecisionProps {
  enrollment: Enrollment;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Sends the answer, and goes on when it is done. */
  onDecide: (act: () => Promise<unknown>) => Promise<void>;
  onOvertaken: (what: string) => void;
}
