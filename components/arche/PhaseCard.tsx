import { FlowRail, Glyph, TierLadder } from "@/components/app/ui/Visuals";
import type { PROCESS } from "./content";

type Phase = (typeof PROCESS.phases)[number];

export function PhaseCard({ phase }: { phase: Phase }) {
  return (
    <div
      data-arche="Phase Card"
      className="flex w-full flex-col items-center gap-[16px] py-[28px] first:pt-[4px] last:pb-[4px] phone:gap-[12px] phone:py-[22px]"
    >
      <div className="flex w-full flex-wrap items-baseline justify-between gap-[8px] phone:flex-col phone:items-center phone:gap-[4px]">
        <h3 className="arche-card-title text-black">{phase.title}</h3>
        <div className="flex items-center gap-[8px]">
          <span className="arche-eyebrow text-arche-accent uppercase">{phase.subtitle}</span>
        </div>
      </div>

      {phase.kind === "badges" && (
        <div className="flex w-full flex-wrap items-center justify-center gap-[10px] py-[4px]">
          {phase.badges.map((badge, idx) => (
            <div key={badge.label} className="flex items-center gap-[10px]">
              <span className="arche-mono inline-flex items-center gap-[8px] border border-dashed border-arche-line bg-white px-[14px] py-[10px] text-[12px] font-semibold tracking-[0.04em] text-black uppercase phone:px-[10px] phone:py-[8px] phone:text-[11px]">
                <Glyph name={badge.icon} size={15} className="text-arche-accent" />
                {badge.label}
              </span>
              {idx < phase.badges.length - 1 && (
                <span className="inline-flex items-center text-arche-accent">
                  <Glyph name="arrow" size={14} />
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {phase.kind === "flow" && (
        <div className="w-full py-[2px]">
          <FlowRail nodes={phase.flow} compact />
        </div>
      )}

      {phase.kind === "ladder" && (
        <div className="w-full max-w-[440px] pt-[2px]">
          <TierLadder activeTier={1} onTime={2} limits={["25", "50", "100"]} compact />
        </div>
      )}

      <span className="arche-mono text-[11px] font-medium tracking-[0.06em] text-black/55 uppercase">
        {phase.note}
      </span>
    </div>
  );
}
