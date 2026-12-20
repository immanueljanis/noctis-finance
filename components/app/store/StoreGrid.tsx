import Link from "next/link";
import { AddressName, Glyph } from "@/components/app/ui";
import { HalftoneImage } from "@/components/arche/primitives/HalftoneImage";
import { Square } from "@/components/arche/primitives/Square";
import { DEPLOYMENT } from "@/lib/deployment";
import { formatTusdt } from "@/lib/noctis";
import { allowedTenors } from "@/lib/plan-preview";
import { tenorChoiceText } from "@/lib/plans";
import { STORE_ITEMS, STORE_NAME, storeImage } from "@/lib/store-catalog";

const MIN_INSTALLMENT = BigInt(DEPLOYMENT.params.minInstallment);

export function StoreGrid() {
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="relative flex flex-wrap items-center justify-between gap-[12px] bg-arche-bg px-[18px] py-[14px]">
        <Square tone="accent" className="pointer-events-none" />
        <span className="arche-mono relative inline-flex items-center gap-[10px] text-[12px] text-black">
          <Glyph name="store" size={16} className="text-arche-accent" />
          <span className="font-semibold">{STORE_NAME}</span>
          <AddressName address={DEPLOYMENT.merchant} head={7} tail={4} />
        </span>
        <span className="arche-mono relative text-[12px] text-app-muted">
          Pay later from your private account · the store gets 97% now
        </span>
      </div>

      <ul className="grid grid-cols-3 gap-[12px] tablet:grid-cols-2 phone:grid-cols-1">
        {STORE_ITEMS.map((item) => {
          const tenors = allowedTenors(item.price, MIN_INSTALLMENT);
          return (
            <li key={item.slug} className="flex">
              <Link
                href={`/store/${item.slug}`}
                className="arche-hover app-focus group relative flex min-w-0 flex-1 flex-col justify-between gap-[18px] bg-white p-[14px] text-black transition-colors hover:bg-arche-accent hover:text-white"
              >
                <Square tone="accent" />
                <div className="relative aspect-[3/2] overflow-hidden border border-dashed border-arche-line bg-white group-hover:border-white/60">
                  <HalftoneImage
                    src={storeImage(item.slug)}
                    alt={item.imageAlt}
                    width={960}
                    height={640}
                    className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.04]"
                  />
                </div>
                <div className="relative flex flex-col gap-[6px] px-[4px]">
                  <span className="flex items-start justify-between gap-[10px]">
                    <span className="font-serif text-[26px] leading-[26px] tracking-[-0.4px]">{item.name}</span>
                    <Glyph
                      name="arrow"
                      size={14}
                      className="mt-[6px] shrink-0 opacity-70 transition-transform group-hover:translate-x-[3px]"
                    />
                  </span>
                  <span className="arche-mono text-[12px] leading-[18px] text-app-muted group-hover:text-white/80">
                    {item.description}
                  </span>
                </div>
                <div className="relative mx-[4px] flex flex-wrap items-end justify-between gap-[10px] border-t border-dashed border-arche-line pt-[12px] group-hover:border-white/40">
                  <span className="arche-mono app-num text-[24px] leading-none font-semibold tracking-[-0.03em]">
                    {formatTusdt(item.price)}
                    <span className="ml-[6px] text-[11px] font-normal tracking-normal opacity-60">tUSDT</span>
                  </span>
                  <span className="arche-mono text-[12px] text-app-muted group-hover:text-white/80">
                    {tenorChoiceText(tenors)}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
