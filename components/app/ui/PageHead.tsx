import type { ReactNode } from "react";
import { PanelEyebrow } from "./Panel";

export type PageHeadProps = {
  eyebrow: string;
  title: string;
  aside?: ReactNode;
  children?: ReactNode;
};

export function PageHead({ eyebrow, title, aside, children }: PageHeadProps) {
  return (
    <div className="mb-[28px] flex flex-wrap items-end justify-between gap-x-[24px] gap-y-[16px]">
      <div className="flex min-w-0 flex-1 flex-col">
        <PanelEyebrow text={eyebrow} />
        <h1 className="mt-[12px] font-serif text-[64px] leading-[60px] tracking-[-1px] text-balance phone:text-[40px] phone:leading-[40px]">
          {title}
        </h1>
        {children && (
          <div className="arche-mono mt-[14px] max-w-[72ch] text-[14px] leading-[22px] text-pretty text-app-muted">{children}</div>
        )}
      </div>
      {aside && <div className="min-w-0 max-w-full">{aside}</div>}
    </div>
  );
}
