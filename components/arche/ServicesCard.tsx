import { Glyph } from "@/components/app/ui/Visuals";
import type { ARCHITECTURE } from "./content";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

type ServicesCardProps = (typeof ARCHITECTURE.cards)[number];

export function ServicesCard({ title, tagline, chips, src, alt, revealDelay }: ServicesCardProps) {
  return (
    <Reveal delay={revealDelay} className="min-w-0">
      <div
        data-arche="Services Card"
        className="flex h-full w-full flex-col"
      >
        <div
          data-arche="Video/Image Content"
          className="arche-hover relative h-[360px] shrink-0 p-[12px] arche-tablet:h-[220px] arche-tablet:p-[6px] phone:h-[230px] phone:p-[6px]"
        >
          <LoadFade kind="overshoot" className="relative h-full w-full overflow-hidden">
            <HalftoneImage src={src} alt={alt} width={1672} height={941} className="object-cover" />
          </LoadFade>
          <Square />
        </div>
        <div
          data-arche="Text Content"
          className="flex flex-1 flex-col justify-between gap-[16px] p-[22px] arche-tablet:gap-[12px] arche-tablet:p-[14px] phone:gap-[12px] phone:p-[14px]"
        >
          <div className="flex flex-col gap-[6px]">
            <TextReveal as="h3" text={title} preset="cardTitle" className="arche-card-title text-black" />
            <p className="arche-mono text-[13px] leading-[18px] text-black/65">{tagline}</p>
          </div>
          <div className="flex flex-wrap gap-[8px]">
            {chips.map((chip) => (
              <span
                key={chip.label}
                className="arche-mono inline-flex items-center gap-[6px] border border-dashed border-arche-line bg-white px-[10px] py-[6px] text-[11px] leading-[14px] font-semibold tracking-[0.04em] text-black uppercase arche-tablet:px-[8px] arche-tablet:py-[5px] arche-tablet:text-[10px]"
              >
                <Glyph name={chip.icon} size={12} className="text-arche-accent" />
                {chip.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Reveal>
  );
}
