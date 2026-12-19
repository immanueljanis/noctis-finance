import { Glyph } from "@/components/app/ui/Visuals";
import { ASSETS, OPERATIONAL } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

export function Operational() {
  return (
    <section
      id="operational"
      data-arche="Operational Section"
      className="relative flex w-full scroll-mt-[100px] flex-col overflow-x-clip py-[88px] arche-tablet:py-[64px] phone:py-[48px]"
    >
      <div
        data-arche="Content"
        className="arche-border-t arche-ops-border relative isolate flex flex-col items-center justify-between gap-[56px] px-[30px] py-[72px] arche-tablet:gap-[44px] arche-tablet:py-[56px] phone:gap-[32px] phone:px-[15px] phone:py-[44px]"
      >
        <div
          data-arche="Background Image"
          className="absolute inset-0 overflow-hidden bg-arche-accent arche-tablet:right-[-1px]"
        >
          <HalftoneImage
            src={ASSETS.operational}
            width={2944}
            height={1394}
            className="relative object-cover object-right phone:rotate-180 phone:opacity-40"
          />
        </div>
        <div
          data-arche="Text"
          className="relative flex w-[1335px] max-w-full shrink-0 flex-col gap-[18px] phone:gap-[12px]"
        >
          <Eyebrow text={OPERATIONAL.eyebrow} tone="white" />
          <TextReveal
            as="h2"
            text={OPERATIONAL.title}
            preset="heading"
            className="arche-h2 w-fit max-w-[780px] text-white arche-tablet:max-w-[520px] phone:max-w-[300px]"
          />
        </div>

        <div className="relative flex w-[1335px] max-w-full shrink-0 flex-col gap-[20px] phone:gap-[14px]">
          {OPERATIONAL.bullets.map((bullet) => (
            <div key={bullet} data-arche="Text" className="rounded-[4px]">
              <TextReveal as="h4" text={bullet} preset="cardTitle" className="arche-bullet" />
            </div>
          ))}
        </div>

        <div
          data-arche="Protocol Stats"
          className="relative grid w-[1335px] max-w-full grid-cols-4 gap-[12px] arche-tablet:grid-cols-2 phone:grid-cols-2 phone:gap-[10px]"
        >
          {OPERATIONAL.stats.map((stat) => (
            <div
              key={stat.value}
              className="arche-hover relative flex min-w-0 flex-col justify-between gap-[12px] bg-white/95 p-[18px] text-black phone:p-[14px]"
            >
              <Square />
              <div className="relative flex items-center justify-between gap-[8px]">
                <span className="arche-mono truncate text-[11px] font-medium tracking-[0.05em] text-black/60 uppercase">
                  {stat.label}
                </span>
                <Glyph name={stat.icon} size={15} className="text-arche-accent" />
              </div>
              <div className="arche-mono app-num relative text-[22px] leading-[24px] font-semibold tracking-[-0.03em] text-black phone:text-[16px] phone:leading-[20px]">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
