import type { AccessNeed } from "@/lib/api/access-need";
import { SignInButton } from "./SignInButton";
import { SignOutButton } from "./SignOutButton";

/**
 * What to do when the server says something is missing to get in. A session without its second factor has to be
 * opened again: it is closed first, and the way in is what comes next.
 */
export function AccessAction({ need }: { need: AccessNeed }) {
  return need === "sign-in" ? <SignInButton /> : <SignOutButton scope="here" variant="primary" size="lg" />;
}
