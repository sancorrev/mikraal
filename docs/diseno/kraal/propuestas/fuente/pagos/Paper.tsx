import { Minus, Plus } from "lucide-react";
import { Button } from "../ui/button";

/** Stands for the file: the real screen uses `FileViewer`. */
export function Paper({ name, cents, reference }: { name: string; cents: string; reference: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-card border border-line-strong">
      <div className="flex flex-wrap items-center gap-1 px-3 py-2">
        <h3 className="mr-auto text-strong wrap-anywhere">{name}</h3>
        <Button variant="ghost" size="icon" aria-label="Más pequeño"><Minus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button>
        <Button variant="ghost" size="icon" aria-label="Más grande"><Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button>
      </div>
      <div className="rounded-b-card border-t border-line bg-muted p-6 max-tablet:p-4">
        <div className="mx-auto flex max-w-sm flex-col gap-5 p-6" style={{ background: "#FFFFFF", color: "#12101C" }}>
          <div className="flex items-center justify-between"><span className="h-3 w-20 rounded-sm bg-[#CBC7D8]" /><span className="text-small text-[#5D5A6B]">Muestra</span></div>
          <p className="text-strong">Transferencia realizada</p>
          <p className="text-title tabular-nums">{cents}</p>
          <dl className="flex flex-col gap-3 text-small">
            {[["Fecha", "3 de noviembre de 2026"], ["Para", "Grupo Scout Brezo 214"], ["Cuenta", "ES91 •••• •••• 1332"], ["Concepto", reference]].map(([k, v]) => <div key={k}><dt className="text-[#5D5A6B]">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </div>
    </div>
  );
}
