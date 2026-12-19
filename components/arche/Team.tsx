import { ASSETS, TEAM } from "./content";
import { Eyebrow } from "./primitives/Eyebrow";
import { TextReveal } from "./primitives/TextReveal";
import { TeamCard } from "./TeamCard";

export function Team() {
  return (
    <section
      id="team"
      data-arche="Team Section"
      className="relative flex w-full flex-col overflow-x-clip py-[96px] arche-tablet:py-[72px] phone:py-[56px]"
    >
      <div
        data-arche="Content"
        className="arche-border-t relative isolate flex flex-col items-center gap-[32px] px-[30px] pt-[48px] pb-[56px] arche-tablet:pt-[32px] arche-tablet:pb-[40px] phone:gap-[24px] phone:px-[15px] phone:pt-[28px] phone:pb-[32px]"
      >
        <div
          data-arche="Text"
          className="relative z-[1] flex w-[1335px] max-w-full flex-col gap-[16px]"
        >
          <Eyebrow text={TEAM.eyebrow} />
          <TextReveal as="h2" text={TEAM.title} preset="heading" className="arche-h2 text-black" />
        </div>
        <div
          data-arche="Background Image"
          className="pointer-events-none absolute inset-0"
        >
          <picture className="block h-full w-full">
            <source media="(max-width: 809.98px)" srcSet={ASSETS.teamPhone} />
            <img
              src={ASSETS.teamDesktop}
              alt=""
              width={1946}
              height={745}
              loading="lazy"
              decoding="async"
              className="block h-full w-full object-contain object-bottom opacity-70"
            />
          </picture>
        </div>
        <div
          data-arche="Content"
          className="relative z-[1] grid w-[1335px] max-w-full grid-cols-3 gap-[24px] arche-tablet:gap-[16px] phone:grid-cols-1 phone:gap-[16px]"
        >
          {TEAM.members.map((member) => (
            <TeamCard key={member.name} {...member} />
          ))}
        </div>
      </div>
    </section>
  );
}
