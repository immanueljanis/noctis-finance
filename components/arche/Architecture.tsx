import { ARCHITECTURE } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { TextReveal } from "./primitives/TextReveal";
import { ServicesCard } from "./ServicesCard";

export function Architecture() {
  return (
    <section
      id="architecture"
      data-arche="Architecture Section"
      className="relative flex w-full scroll-mt-[100px] flex-col overflow-x-clip py-[80px] arche-tablet:py-[64px] phone:py-[48px]"
    >
      <div
        data-arche="Content"
        className="arche-border-t relative flex flex-col items-center gap-[32px] px-[30px] pt-[48px] pb-[40px] arche-tablet:pt-[32px] phone:gap-[24px] phone:px-[15px] phone:pt-[28px] phone:pb-0"
      >
        <div
          data-arche="Text"
          className="flex w-[1335px] max-w-full flex-col gap-[16px]"
        >
          <Eyebrow text={ARCHITECTURE.eyebrow} />
          <TextReveal as="h2" text={ARCHITECTURE.title} preset="heading" className="arche-h2 text-black" />
        </div>
        <div
          data-arche="Content"
          className="grid w-[1335px] max-w-full grid-cols-3 gap-[24px] arche-tablet:gap-[16px] phone:grid-cols-1 phone:gap-[20px]"
        >
          {ARCHITECTURE.cards.map((card) => (
            <ServicesCard key={card.title} {...card} />
          ))}
        </div>
      </div>
    </section>
  );
}
