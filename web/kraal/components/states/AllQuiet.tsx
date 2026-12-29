import { BrandPanel } from "../BrandPanel";
import { Mosaic } from "../mosaic/Mosaic";

/** There is nothing to do here, and that is good news: instead of an empty box, the purple with a piece of the mosaic. */
export function AllQuiet({ title, text }: { title: string; text: string }) {
  return (
    <BrandPanel
      ornament={
        <>
          <Mosaic view="square" className="absolute inset-y-0 right-0 hidden aspect-square @min-[36rem]:block" />
          <Mosaic view="strip" className="absolute inset-x-0 bottom-0 aspect-[2/1] tablet:hidden" />
        </>
      }
    >
      {/* On a phone, room for the strip: half as tall as it is wide. */}
      <div className="flex flex-col justify-end gap-1 max-tablet:pb-[50cqw] tablet:min-h-[13rem] @min-[36rem]:max-w-[50%]">
        <p className="text-title">{title}</p>
        <p>{text}</p>
      </div>
    </BrandPanel>
  );
}
