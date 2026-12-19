import { Accordion } from "./Accordion";
import { FAQ } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

export function Faq() {
  return (
    <section
      id="faq"
      data-arche="FAQ Section"
      className="arche-border-t relative flex w-full scroll-mt-[100px] flex-col items-center overflow-x-clip px-[30px] pb-[96px] arche-tablet:pb-[72px] phone:scroll-mt-0 phone:px-[15px] phone:pb-[56px]"
    >
      <Reveal
        delay={0.1}
        name="Question Content"
        className="flex w-[1335px] max-w-full flex-col gap-[24px] phone:gap-[20px]"
      >
        <div
          data-arche="Text"
          className="flex flex-col gap-[16px] pt-[48px] arche-tablet:pt-[32px] phone:pt-[28px]"
        >
          <Eyebrow text={FAQ.eyebrow} />
          <TextReveal as="h2" text={FAQ.title} preset="heading" className="arche-h2 text-black" />
        </div>
        <div data-arche="Accordion" className="relative w-full shrink-0">
          <Accordion />
          <span className="pointer-events-none absolute inset-0 z-[1]">
            <Square />
          </span>
        </div>
      </Reveal>
    </section>
  );
}
