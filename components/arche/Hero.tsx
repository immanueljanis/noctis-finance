import { FlowRail } from "@/components/app/ui/Visuals";
import { ASSETS, HERO, PRIMARY, PRIMARY_SHORT, SECONDARY, SECONDARY_SHORT } from "./content";
import { Button } from "./primitives/Button";
import { Eyebrow } from "./primitives/Eyebrow";
import { LoadFade } from "./primitives/LoadFade";
import { TextReveal } from "./primitives/TextReveal";

const HERO_FADE =
  "linear-gradient(180deg, #F5F5F5 11.638%, rgba(245,245,245,.68) 53.448%, rgba(245,245,245,0) 84.483%, rgba(245,245,245,0) 94.828%)";

export function Hero() {
  return (
    <section
      id="hero"
      data-arche="Hero Section"
      className="relative isolate flex min-h-[86vh] w-full scroll-mt-[100px] flex-col justify-center overflow-x-clip arche-tablet:min-h-[78vh] phone:min-h-0"
    >
      <div
        data-arche="Background Image"
        className="absolute bottom-0 left-1/2 h-full w-full -translate-x-1/2 arche-tablet:top-1/2 arche-tablet:bottom-auto arche-tablet:h-full arche-tablet:w-full arche-tablet:-translate-y-1/2 phone:top-1/2 phone:bottom-auto phone:h-[740px] phone:w-full phone:-translate-y-1/2"
      >
        <picture className="block h-full w-full">
          <source media="(max-width: 809.98px)" srcSet={ASSETS.heroPhone} />
          <source media="(max-width: 1023.98px)" srcSet={ASSETS.heroTablet} />
          <img
            src={ASSETS.heroDesktop}
            alt={HERO.imageAlt}
            width={1672}
            height={941}
            fetchPriority="high"
            className="block h-full w-full object-cover object-right arche-tablet:object-center phone:object-center"
          />
        </picture>
        <div
          aria-hidden
          className="absolute bottom-0 left-0 h-[220px] w-full rotate-180 phone:bottom-[-40px] phone:h-[240px]"
          style={{ background: HERO_FADE }}
        />
      </div>
      <div
        data-arche="Heading"
        className="relative flex w-full flex-col justify-center gap-[18px] px-[30px] pt-[80px] pb-[88px] arche-tablet:py-[72px] phone:gap-[14px] phone:px-[15px] phone:pt-[72px] phone:pb-[56px]"
      >
        <Eyebrow text={HERO.eyebrow} />
        <TextReveal
          as="h1"
          text={HERO.title}
          preset="heroTitle"
          className="arche-h1 w-[5.45em] max-w-full text-black arche-tablet:w-[440px] phone:w-[290px]"
          phoneFade={{ delay: 0.4 }}
        />
        <TextReveal
          text={HERO.body}
          preset="eyebrow"
          className="arche-body w-[560px] max-w-full arche-tablet:w-[460px] phone:w-[300px]"
          phoneFade={{ delay: 0.5 }}
        />
        <div
          data-arche="Button Content"
          className="flex items-center gap-[20px] pt-[8px] phone:gap-[12px] phone:pt-[4px]"
        >
          <LoadFade delay={0.5} className="phone:hidden">
            <Button variant="primaryLarge" {...PRIMARY} className="w-auto! min-w-[152px] px-[24px]" />
          </LoadFade>
          <LoadFade delay={0.55} className="phone:hidden">
            <Button variant="secondary" {...SECONDARY} className="w-auto! min-w-[136px] px-[22px]" />
          </LoadFade>
          <LoadFade delay={0.5} className="hidden phone:block">
            <Button variant="primarySmall" {...PRIMARY_SHORT} className="w-auto! min-w-[126px] px-[18px]" />
          </LoadFade>
          <LoadFade delay={0.55} className="hidden phone:block">
            <Button variant="secondarySmall" {...SECONDARY_SHORT} className="w-auto! min-w-[112px] px-[16px]" />
          </LoadFade>
        </div>
        <LoadFade delay={0.65} className="w-full max-w-[740px] pt-[20px] arche-tablet:max-w-[680px] phone:pt-[14px]">
          <FlowRail nodes={HERO.flow} unlinkAfterIndex={1} compact />
        </LoadFade>
      </div>
    </section>
  );
}
