import { Suspense } from "react";
import { ASSETS, CTA, CTA_PRIMARY, CTA_PRIMARY_SHORT, CTA_SECONDARY, CTA_SECONDARY_SHORT } from "./content";
import { LiveMetric } from "./LiveMetric";
import { Button } from "./primitives/Button";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Cross } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

const TOP_FADE = "linear-gradient(180deg, #F5F5F5 1.724%, rgba(245,245,245,0) 21.983%, rgba(245,245,245,0) 52.586%)";
const BOTTOM_FADE = "linear-gradient(180deg, #F5F5F5 4.741%, rgba(245,245,245,.81) 11.207%, rgba(245,245,245,0) 52.586%)";

export function Cta() {
  return (
    <section
      data-arche="Desktop"
      className="arche-rails relative isolate flex min-h-[440px] w-full shrink-0 flex-col items-center justify-center overflow-x-clip px-[30px] py-[88px] arche-tablet:min-h-[360px] arche-tablet:py-[64px] phone:min-h-0 phone:px-[15px] phone:py-[64px]"
    >
      <div data-arche="Background Image" className="pointer-events-none absolute inset-0 overflow-hidden">
        <LoadFade kind="overshoot" className="absolute inset-0 z-[1]">
          <HalftoneImage src={ASSETS.cta} width={1672} height={941} className="object-cover object-center" />
        </LoadFade>
        <div aria-hidden className="absolute inset-0 z-[2]" style={{ background: TOP_FADE }} />
        <div aria-hidden className="absolute inset-0 z-[2] rotate-180" style={{ background: BOTTOM_FADE }} />
      </div>
      <div
        data-arche="Content"
        className="relative z-[6] flex w-[1335px] max-w-full shrink-0 flex-col gap-[16px]"
      >
        <div data-arche="Eyebrow" className="flex items-center gap-[8px] phone:gap-[4px]">
          <Cross />
          <Suspense fallback={<p className="arche-eyebrow text-black">{CTA.eyebrow}</p>}>
            <LiveMetric variant="eyebrow" fallback={CTA.eyebrow} className="arche-eyebrow text-black" />
          </Suspense>
        </div>
        <div data-arche="Heading" className="flex flex-col gap-[14px] phone:gap-[10px]">
          <TextReveal
            as="h2"
            text={CTA.title}
            preset="heading"
            className="arche-h2 w-[620px] max-w-full text-black arche-tablet:w-[440px] phone:w-auto"
          />
          <TextReveal text={CTA.body} preset="body" className="arche-body text-black" />
          <div data-arche="Button" className="flex pt-[16px] phone:pt-[10px]">
            <Reveal delay={0.3}>
              <div className="flex items-center gap-[16px] phone:hidden">
                <Button variant="primaryLarge" {...CTA_PRIMARY} className="w-auto! min-w-[164px] px-[24px]" />
                <Button variant="secondary" {...CTA_SECONDARY} className="w-auto! min-w-[164px] px-[22px]" />
              </div>
              <div className="hidden items-center gap-[12px] phone:flex">
                <Button variant="primarySmall" {...CTA_PRIMARY_SHORT} className="w-auto! min-w-[132px] px-[16px]" />
                <Button variant="secondarySmall" {...CTA_SECONDARY_SHORT} className="w-auto! min-w-[112px] px-[16px]" />
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
