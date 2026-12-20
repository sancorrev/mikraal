import { t } from "@mikraal/common/i18n";
import { Provisional } from "@/components/Provisional";

export default function SignIn() {
  return <Provisional message={t("provisional.signIn")} />;
}
