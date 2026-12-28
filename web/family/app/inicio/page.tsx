import { Provisional } from "@/components/Provisional";
import { ResumeApplication } from "./ResumeApplication";
import { SignOut } from "./SignOut";

export default function Page() {
  return (
    <Provisional message="provisional.home" back="/">
      <ResumeApplication />
      <SignOut />
    </Provisional>
  );
}
