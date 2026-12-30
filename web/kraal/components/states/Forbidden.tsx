import { ApiError } from "@/lib/api/errors";
import { Card } from "../ui/card";
import { ProblemState } from "./ProblemState";

const FORBIDDEN = new ApiError("forbidden", 403);

/** Somebody has come to a page that is not theirs, as the server would tell them. */
export const Forbidden = () => (
  <Card>
    <ProblemState problem={FORBIDDEN} onRetry={() => location.reload()} />
  </Card>
);
