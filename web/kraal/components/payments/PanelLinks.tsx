import Link from "next/link";
import { Button } from "../ui/button";

/** Where a panel leads, along its foot: from side to side, inside a `Section`. */
export function PanelLinks({ links }: { links: readonly { label: string; href: string }[] }) {
  return (
    <div className="-mx-4 -mb-4 flex divide-x divide-line border-t border-line *:flex-1 *:rounded-none">
      {links.map(({ label, href }) => (
        <Button key={href} asChild variant="ghost" size="sm" className="compact:min-h-button">
          <Link href={href}>{label}</Link>
        </Button>
      ))}
    </div>
  );
}
