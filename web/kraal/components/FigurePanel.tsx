import { BrandPanel } from "./BrandPanel";
import { QuietMosaic } from "./mosaic/QuietMosaic";

/** The one figure that somebody comes back to look at. */
export function FigurePanel({ figure, text }: { figure: string; text: string }) {
  return (
    <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
      <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]">
        <p className="text-title tabular-nums">{figure}</p>
        <p>{text}</p>
      </div>
    </BrandPanel>
  );
}
