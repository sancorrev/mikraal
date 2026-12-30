"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isInside } from "@/lib/navigation/destinations";
import { openAreas } from "@/lib/requests/areas";
import { useFrame } from "../frame/FrameContext";
import { useTexts } from "../Texts";
import { ToolbarDivider } from "../Toolbar";
import { Picker, PickerItemContent, pickerItemLook } from "../ui/picker";
import { PopoverClose } from "../ui/popover";

/**
 * Which kind of request is on screen, and the way to the others, with how many wait in each one. Only the kinds this
 * person decides, as the server says: whoever came by an address of another kind chooses one of theirs. With just one,
 * there is nowhere else to go.
 */
export function AreaPicker() {
  const t = useTexts();
  const path = usePathname();
  const { summary } = useFrame();
  const areas = summary.status === "ready" ? openAreas(summary.data) : [];
  const current = areas.find(({ href }) => isInside(path, href));
  if (areas.length < 2) return null;
  return (
    <>
      <Picker label={t("requests.area")} value={t(current ? `area.${current.key}` : "requests.chooseArea")} count={current?.count}>
        <nav aria-label={t("requests.areas")}>
          <ul>
            {areas.map(({ key, href, count }) => (
              <li key={key}>
                <PopoverClose asChild>
                  <Link href={href} prefetch={false} aria-current={key === current?.key ? "page" : undefined} className={pickerItemLook}>
                    <PickerItemContent label={t(`area.${key}`)} count={count} isChosen={key === current?.key} />
                  </Link>
                </PopoverClose>
              </li>
            ))}
          </ul>
        </nav>
      </Picker>
      <ToolbarDivider />
    </>
  );
}
