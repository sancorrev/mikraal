"use client";

import { useState } from "react";
import type { MessageKey } from "@mikraal/common/i18n";
import { CheckRow, Field } from "@/components/controls";
import { Title } from "@/components/inside/pieces";
import { AreaFailed } from "@/components/inside/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { Screen } from "@/components/Screen";
import { Button, SquareButton } from "@/components/ui";
import { childrenApi } from "@/lib/children/client";
import { dataChangesApi } from "@/lib/data-changes/client";
import { cleanAddress, isPostalCode, MAX } from "@/lib/data-changes/request";
import type { Address, DataChanges } from "@/lib/data-changes/types";
import type { Whose } from "@/lib/whose";
import b from "@/components/inside/blocks.module.css";
import s from "./change-data.module.css";

/** Another child whose data the account can change. */
export interface Housemate {
  place: string;
  name: string;
  changes: DataChanges;
}

function missingIn(a: Address): MessageKey | undefined {
  if (!a.line) return "data.address.noLine";
  if (!isPostalCode(a.postalCode)) return "data.address.noPostalCode";
  return a.municipality ? undefined : "data.address.noTown";
}

/** 30 · «Nuevo domicilio», once for every child who lives there. They come marked: whoever does not is unmarked. */
export function AddressStep(props: {
  whose: Whose;
  name: string;
  address?: Address;
  /** Who was chosen before, if the person comes back to correct it. */
  chosen?: { here: boolean; others: readonly string[] };
  onBack: () => void;
  onUse: (moved: { address: Address; here: boolean; others: Housemate[] }) => void;
}) {
  const t = useT();
  const { whose, chosen } = props;
  const [address, setAddress] = useState<Address>(props.address ?? { line: "", postalCode: "", municipality: "" });
  const [here, setHere] = useState(chosen?.here ?? true);
  const [left, setLeft] = useState<readonly string[]>();
  const others = useLoaded(whose.place, () => housematesOf(whose));
  const isOut = (place: string) => (left ? left.includes(place) : chosen !== undefined && !chosen.others.includes(place));
  const housemates = others.data ?? [];
  const living = housemates.filter((o) => !isOut(o.place));
  const written = cleanAddress(address);
  const missing = missingIn(written) ?? (others.data === undefined ? "data.address.waiting" : !here && living.length === 0 ? "data.address.nobody" : undefined);
  const set = (part: keyof Address) => (e: { target: { value: string } }) => setAddress({ ...address, [part]: e.target.value });

  return (
    <Screen
      gap={28}
      offlineMessage="data.offline"
      header={<><SquareButton icon="chevronLeft" label={t("common.back")} onClick={props.onBack} /><p className={b.who}>{props.name}</p></>}
      actions={
        missing ? (
          <Button kind="disabled">{t(missing)}</Button>
        ) : (
          <Button center onClick={() => props.onUse({ address: written, here, others: living })}>{t("data.address.use")}</Button>
        )
      }
    >
      <Title as="h1" size={44} focusable>{t("data.address.new")}</Title>
      <div className={s.fields}>
        <Field label={t("data.address.line")} value={address.line} maxLength={MAX.line} autoComplete="street-address" onChange={set("line")} />
        <Field label={t("data.address.postalCode")} value={address.postalCode} maxLength={MAX.postalCode} inputMode="numeric" autoComplete="postal-code" onChange={set("postalCode")} />
        <Field label={t("data.address.town")} value={address.municipality} maxLength={MAX.municipality} autoComplete="address-level2" onChange={set("municipality")} />
        <Field
          label={<>{t("data.address.province")} <span className={s.optional}>{t("health.optional")}</span></>}
          value={address.province ?? ""}
          maxLength={MAX.province}
          autoComplete="address-level1"
          onChange={set("province")}
        />
      </div>
      {others.error !== undefined && !others.data && (
        <AreaFailed title={t("data.address.othersFailed")} help={t("home.areaFailedHelp")} retry={others.reload} busy={others.loading} />
      )}
      {housemates.length > 0 && (
        <section className={b.closer}>
          <Title as="h2" size={27}>{t("data.address.who")}</Title>
          <div role="group" aria-label={t("data.address.who")} className={s.who}>
            <CheckRow bare title={whose.name} checked={here} onChange={setHere} />
            {housemates.map((o) => {
              const now = o.changes.current?.address;
              return (
                <CheckRow
                  key={o.place}
                  bare
                  title={o.name}
                  detail={now ? t("data.saysNowShort", { value: now.line }) : undefined}
                  checked={!isOut(o.place)}
                  onChange={(on) => setLeft(housemates.map((h) => h.place).filter((p) => (p === o.place ? !on : isOut(p))))}
                />
              );
            })}
          </div>
        </section>
      )}
    </Screen>
  );
}

/** The other children whose data this account can change, with what theirs say. One's own record stands alone. */
async function housematesOf(whose: Whose): Promise<Housemate[]> {
  if (whose.isMe) return [];
  const children = (await childrenApi.list()).children.filter((c) => c.id !== whose.id && c.myRights.includes("documents"));
  return Promise.all(children.map(async (c) => ({ place: c.id, name: c.name, changes: await dataChangesApi.of(c.id) })));
}
