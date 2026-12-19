import { Glyph } from "@/components/app/ui/Visuals";
import { MANIFESTO } from "./content";
import { LoadFade } from "./primitives/LoadFade";
import { Reveal } from "./primitives/Reveal";
import { Square } from "./primitives/Square";

function XMark() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      aria-hidden
      className="shrink-0"
    >
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}

export function ManifestoCard() {
  return (
    <Reveal name="Manifesto Card" className="w-full max-w-[468px] shrink-0 arche-tablet:max-w-[410px] phone:max-w-[360px]">
      <LoadFade
        kind="spring"
        className="arche-hover arche-shadow-manifesto relative flex w-full flex-col justify-between gap-[28px] bg-arche-accent p-[36px] arche-tablet:gap-[22px] arche-tablet:p-[30px] phone:gap-[20px] phone:p-[24px]"
      >
        <span className="pointer-events-none absolute inset-[14px] z-[6] opacity-80">
          <Square tone="white" />
        </span>

        <div className="relative flex items-center justify-between gap-[10px]">
          <span className="arche-mono text-[11px] font-medium tracking-[0.08em] text-white/80 uppercase">
            {MANIFESTO.label}
          </span>
          <span className="arche-mono border border-dashed border-white/50 px-[8px] py-[2px] text-[10px] font-semibold tracking-[0.06em] text-white uppercase">
            {MANIFESTO.tag}
          </span>
        </div>

        <div className="relative flex flex-col gap-[14px]">
          {MANIFESTO.rows.map((row) => (
            <div
              key={row.label}
              className={`relative flex items-center justify-between gap-[12px] p-[16px] phone:p-[13px] ${
                row.pass
                  ? "bg-white text-black"
                  : "border border-dashed border-white/40 bg-white/10 text-white"
              }`}
            >
              <div className="flex min-w-0 items-center gap-[12px]">
                <span
                  className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center border border-dashed ${
                    row.pass
                      ? "border-arche-line text-arche-accent"
                      : "border-white/45 text-white/85"
                  }`}
                >
                  <Glyph name={row.icon} size={16} />
                </span>
                <div className="flex min-w-0 flex-col gap-[2px]">
                  <div className="flex items-center gap-[8px]">
                    <span className="font-serif text-[26px] leading-[26px] tracking-[-0.3px] phone:text-[22px] phone:leading-[22px]">
                      {row.label}
                    </span>
                  </div>
                  <span
                    className={`arche-mono truncate text-[12px] leading-[16px] ${
                      row.pass ? "text-black/70" : "text-white/75"
                    }`}
                  >
                    {row.detail}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-[4px]">
                <span
                  className={`inline-flex h-[28px] w-[28px] items-center justify-center ${
                    row.pass
                      ? "bg-arche-accent text-white"
                      : "border border-white/50 bg-black/25 text-white"
                  }`}
                >
                  {row.pass ? <Glyph name="check" size={15} /> : <XMark />}
                </span>
                <span
                  className={`arche-mono text-[9px] font-semibold tracking-[0.08em] uppercase ${
                    row.pass ? "text-arche-accent" : "text-white/75"
                  }`}
                >
                  {row.badge}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="relative flex items-center justify-between pt-[2px]">
          <h4 className="arche-bullet text-[22px]! leading-[24px]!">{MANIFESTO.signature}</h4>
          <Glyph name="unlink" size={16} className="text-white/80" />
        </div>
      </LoadFade>
    </Reveal>
  );
}
