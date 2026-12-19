"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { FAQ } from "./content";
import { Cross } from "./primitives/Square";
import { SPRING_ACCORDION, SPRING_UI, SPRING_UI_06 } from "./primitives/tokens";

const INSTANT = { duration: 0 } as const;

type ItemProps = {
  question: string;
  answer: string;
  pills: readonly string[];
  open: boolean;
  onToggle: () => void;
  reduced: boolean;
};

function AccordionItem({ question, answer, pills, open, onToggle, reduced }: ItemProps) {
  const answerId = useId();
  const layout = reduced ? INSTANT : SPRING_ACCORDION;
  return (
    <motion.div
      layout
      transition={{ layout }}
      data-arche={open ? "Open" : "Closed"}
      className={`flex w-full shrink-0 flex-col overflow-hidden border-b border-dashed border-white/25 last:border-b-0 ${
        open ? "pb-[16px]" : "h-[64px] phone:h-[72px]"
      }`}
    >
      <motion.h3
        layout
        transition={{ layout }}
        className={`shrink-0 ${open ? "min-h-[56px] py-[10px]" : "h-[64px] phone:h-[72px]"}`}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={answerId}
          onClick={onToggle}
          className="flex h-full w-full cursor-pointer items-center gap-[10px] text-left"
        >
          <motion.span layout="position" transition={{ layout }} className="flex shrink-0">
            <Cross tone="white" />
          </motion.span>
          <motion.span
            layout="position"
            transition={{ layout }}
            className="arche-faq-q min-w-0 flex-1 leading-[22px]!"
          >
            {question}
          </motion.span>
          <motion.span
            layout="position"
            transition={{ layout }}
            className="flex shrink-0 items-center gap-[6px] phone:hidden"
          >
            {pills.map((pill) => (
              <span
                key={pill}
                className="arche-mono border border-dashed border-white/45 bg-white/10 px-[8px] py-[3px] text-[10px] font-semibold tracking-[0.05em] text-white uppercase"
              >
                {pill}
              </span>
            ))}
          </motion.span>
          <motion.span
            layout="position"
            transition={{ layout }}
            aria-hidden
            className="relative h-[36px] w-[36px] shrink-0 rounded-[8px]"
          >
            <span className="absolute top-1/2 left-1/2 h-[2px] w-[14px] -translate-x-1/2 -translate-y-1/2 bg-white" />
            <span className="absolute top-1/2 left-1/2 h-[14px] w-[2px] -translate-x-1/2 -translate-y-1/2">
              <motion.span
                className="block h-full w-full bg-white"
                initial={false}
                animate={{ rotate: open ? -90 : 0 }}
                transition={reduced ? INSTANT : SPRING_UI_06}
              />
            </span>
          </motion.span>
        </button>
      </motion.h3>
      <motion.div
        layout="position"
        id={answerId}
        role="region"
        aria-hidden={!open}
        initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ ...(reduced ? INSTANT : SPRING_UI), layout }}
        className="flex shrink-0 flex-wrap items-center gap-[10px] pl-[15px] pr-[12px]"
      >
        <p className="arche-faq-a leading-[22px]!">{answer}</p>
        <span className="hidden items-center gap-[6px] phone:flex">
          {pills.map((pill) => (
            <span
              key={pill}
              className="arche-mono border border-dashed border-white/45 bg-white/10 px-[7px] py-[2px] text-[10px] font-semibold tracking-[0.05em] text-white uppercase"
            >
              {pill}
            </span>
          ))}
        </span>
      </motion.div>
    </motion.div>
  );
}

export function Accordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const reduced = useReducedMotion() ?? false;

  return (
    <div
      data-arche="Variant 2"
      className="relative flex w-full flex-col justify-center bg-arche-accent px-[20px] py-[14px] phone:px-[14px] phone:py-[10px] after:pointer-events-none after:absolute after:inset-0 after:border-[5px] after:border-solid after:border-white after:content-['']"
    >
      <LayoutGroup>
        {FAQ.items.map((item, i) => (
          <AccordionItem
            key={item.question}
            {...item}
            open={openIndex === i}
            reduced={reduced}
            onToggle={() => setOpenIndex((current) => (current === i ? null : i))}
          />
        ))}
      </LayoutGroup>
    </div>
  );
}
