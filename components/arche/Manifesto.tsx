import { ASSETS, MANIFESTO } from "./content";
import { ManifestoCard } from "./ManifestoCard";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";

const TOP_FADE = "linear-gradient(180deg, #F5F5F5 0%, rgba(245,245,245,0) 14%, rgba(245,245,245,0) 52.586%)";
const BOTTOM_FADE = "linear-gradient(180deg, #F5F5F5 2%, rgba(245,245,245,0) 16%, rgba(245,245,245,0) 52.586%)";

export function Manifesto() {
  return (
    <section
      id="manifesto"
      data-arche="Manifesto Section"
      className="relative isolate flex w-full flex-col items-center justify-center overflow-hidden px-[30px] py-[104px] arche-tablet:py-[80px] phone:px-[15px] phone:py-[72px]"
    >
      <div
        data-arche="Background Image"
        className="pointer-events-none absolute inset-0 flex gap-[10px] phone:gap-0"
      >
        <div className="relative flex-1 overflow-hidden">
          <HalftoneImage
            src={ASSETS.manifestoLeft}
            width={349}
            height={941}
            className="object-contain object-left phone:object-cover"
          />
        </div>
        <div className="relative flex-1 overflow-hidden">
          <HalftoneImage
            src={ASSETS.manifestoRight}
            width={349}
            height={941}
            className="object-contain object-right phone:object-cover"
          />
        </div>
        <div aria-hidden className="absolute inset-0 z-[1]" style={{ background: TOP_FADE }} />
        <div aria-hidden className="absolute inset-0 z-[1] rotate-180" style={{ background: BOTTOM_FADE }} />
      </div>
      <div
        data-arche="Content"
        className="relative z-[1] flex w-[1335px] max-w-full shrink-0 flex-col items-center gap-[52px] arche-tablet:gap-[40px] phone:gap-[32px]"
      >
        <div data-arche="Content" className="flex w-full flex-col items-center gap-[18px]">
          <Eyebrow text={MANIFESTO.eyebrow} mode="static" />
          <h2 className="arche-h2 w-[780px] max-w-full text-center text-black arche-tablet:w-[540px] phone:w-[320px]">
            {MANIFESTO.title}
          </h2>
        </div>
        <ManifestoCard />
      </div>
    </section>
  );
}
