import { NeedsSession } from "@/components/NeedsSession";
import { Provisional } from "@/components/Provisional";

/** Where an invitation's link leads. Not designed yet (package 03): it only checks who is there. */
export default function Page() {
  return (
    <Provisional message="provisional.invitation" back="/inicio">
      <NeedsSession />
    </Provisional>
  );
}
