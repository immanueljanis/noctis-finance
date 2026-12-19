import { Suspense } from "react";
import { Glyph, QuickTile } from "@/components/app/ui/Visuals";
import { ASSETS, CLIENTS } from "./content";
import { LiveMetric, LiveMetricSkeleton } from "./LiveMetric";
import { Eyebrow } from "./primitives/Eyebrow";
import { HalftoneImage } from "./primitives/HalftoneImage";
import { Square } from "./primitives/Square";
import { TextReveal } from "./primitives/TextReveal";

const CLIENTS_VEIL =
  "linear-gradient(180deg, #F5F5F5 10%, rgba(245,245,245,0.6) 42%, rgba(245,245,245,0.2) 100%)";

function ClientLogo({ name, icon }: (typeof CLIENTS.logos)[number]) {
  return (
    <div
      data-arche="Client Logo"
      className="arche-hover relative flex h-[74px] min-w-0 items-center justify-center gap-[10px] bg-arche-bg/85 px-[16px] py-[18px] phone:h-[62px] phone:gap-[8px] phone:px-[10px]"
    >
      <Square />
      <Glyph
        name={icon}
        size={16}
        className="arche-logo-img relative text-arche-accent"
      />
      <span className="arche-logo-img arche-mono relative truncate text-center text-[14px] leading-[18px] font-semibold whitespace-nowrap text-black uppercase phone:text-[11px] phone:leading-[14px]">
        {name}
      </span>
    </div>
  );
}

export function Clients() {
  return (
    <section
      id="clients"
      data-arche="Clients Section"
      className="relative isolate flex w-full flex-col items-center overflow-x-clip px-[30px] py-[88px] arche-tablet:py-[72px] phone:px-[15px] phone:py-[56px]"
    >
      <div
        data-arche="Background Image"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[440px] arche-tablet:h-[360px] phone:h-[260px]"
      >
        <HalftoneImage src={ASSETS.clients} width={1672} height={941} className="object-cover object-bottom opacity-60" />
        <div aria-hidden className="absolute inset-0 z-[1]" style={{ background: CLIENTS_VEIL }} />
      </div>
      <div
        data-arche="Content"
        className="relative z-[2] flex w-[1335px] max-w-full shrink-0 flex-col gap-[24px] phone:gap-[18px]"
      >
        <Eyebrow text={CLIENTS.eyebrow} />
        <TextReveal
          as="h2"
          text={CLIENTS.title}
          preset="heading"
          className="arche-h2 w-[820px] max-w-full text-black arche-tablet:w-[560px] phone:w-full"
        />
        <div
          data-arche="Logo"
          className="grid grid-cols-6 gap-[12px] pt-[12px] arche-tablet:grid-cols-3 arche-tablet:gap-[12px] phone:grid-cols-2 phone:gap-[10px]"
        >
          {CLIENTS.logos.map((logo) => (
            <ClientLogo key={logo.name} {...logo} />
          ))}
        </div>
        <Suspense fallback={<LiveMetricSkeleton variant="strip" />}>
          <LiveMetric variant="strip" />
        </Suspense>
        <div
          data-arche="Quick Launchpad"
          className="grid grid-cols-5 gap-[12px] pt-[4px] arche-tablet:grid-cols-6 phone:grid-cols-2 phone:gap-[10px]"
        >
          {CLIENTS.launch.map((tile, idx) => (
            <div
              key={tile.href}
              className={`min-w-0 ${idx < 3 ? "arche-tablet:col-span-2" : "arche-tablet:col-span-3"} ${
                idx === 0 ? "phone:col-span-2" : ""
              }`}
            >
              <QuickTile {...tile} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
