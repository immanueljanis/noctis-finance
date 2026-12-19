import { ASSETS, PROCESS } from "./content";
import { PhaseCard } from "./PhaseCard";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

export function Process() {
  return (
    <section
      id="process"
      data-arche="Process Section"
      className="relative z-[1] flex h-auto w-full scroll-mt-[100px] flex-col items-center gap-[36px] overflow-x-clip px-[30px] py-[96px] arche-tablet:gap-[28px] arche-tablet:py-[72px] phone:gap-[24px] phone:px-[15px] phone:py-[56px]"
    >
      <div data-arche="Background Image" className="pointer-events-none absolute inset-0 flex flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.processFrame} width={1648} height={2944} className="object-cover object-top" />
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <HalftoneImage src={ASSETS.processFrame} width={1648} height={2944} className="object-cover object-bottom" />
        </div>
      </div>
      <div
        data-arche="Text"
        className="relative flex w-[1335px] max-w-full shrink-0 flex-col items-center gap-[16px] text-center"
      >
        <Eyebrow text={PROCESS.eyebrow} />
        <TextReveal as="h2" text={PROCESS.title} preset="heading" className="arche-h2 text-black" />
      </div>
      <div
        data-arche="Content"
        className="arche-shadow-process relative flex w-[640px] max-w-full shrink-0 flex-col items-stretch bg-arche-bg/92 p-[36px] backdrop-blur-[2px] arche-tablet:w-[580px] arche-tablet:p-[28px] phone:w-full phone:p-[20px]"
      >
        <Square />
        <div className="relative flex flex-col divide-y divide-dashed divide-arche-line">
          {PROCESS.phases.map((phase) => (
            <PhaseCard key={phase.title} phase={phase} />
          ))}
        </div>
      </div>
    </section>
  );
}
