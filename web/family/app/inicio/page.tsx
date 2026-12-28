import { Provisional } from "@/components/Provisional";
import { ResumeApplication } from "./ResumeApplication";

export default function Page() {
  return (
    <Provisional message="provisional.home" back="/">
      <ResumeApplication />
    </Provisional>
  );
}
