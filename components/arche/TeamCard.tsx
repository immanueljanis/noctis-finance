import { Glyph } from "@/components/app/ui/Visuals";
import type { TEAM } from "./content";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Cross } from "./primitives/Square";

type TeamCardProps = (typeof TEAM.members)[number];

export function TeamCard({ name, pill, icon, src, alt }: TeamCardProps) {
  return (
    <Reveal className="min-w-0">
      <Reveal name="Team Card">
        <div className="flex h-[420px] w-full flex-col bg-arche-accent arche-tablet:h-[290px] phone:h-[280px]">
          <div
            data-arche="Video/Image Content"
            className="min-h-0 flex-1 p-[12px] arche-tablet:p-[6px] phone:p-[6px]"
          >
            <LoadFade kind="overshoot" className="relative h-full w-full overflow-hidden">
              <HalftoneImage src={src} alt={alt} width={2944} height={1648} className="object-cover" />
            </LoadFade>
          </div>
          <div
            data-arche="Text Content"
            className="flex shrink-0 items-center justify-between gap-[12px] px-[24px] py-[20px] arche-tablet:px-[14px] arche-tablet:py-[14px] phone:px-[16px] phone:py-[14px]"
          >
            <div className="flex min-w-0 items-center gap-[8px]">
              <Cross tone="white" />
              <h3 className="arche-card-title truncate text-arche-bg">{name}</h3>
            </div>
            <span className="arche-mono inline-flex shrink-0 items-center gap-[6px] border border-dashed border-white/60 bg-white/10 px-[10px] py-[5px] text-[11px] leading-[14px] font-semibold tracking-[0.06em] text-white uppercase arche-tablet:px-[7px] arche-tablet:text-[10px]">
              <Glyph name={icon} size={12} />
              {pill}
            </span>
          </div>
        </div>
      </Reveal>
    </Reveal>
  );
}
