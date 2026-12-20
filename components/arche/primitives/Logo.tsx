import Link from "next/link";
import { BrandMark } from "./BrandMark";

export function Logo({
  className = "",
  href = "#hero",
  label = "NOCTIS",
}: {
  className?: string;
  href?: string;
  label?: string;
}) {
  const classes = `flex shrink-0 items-center gap-[10px] text-black ${className}`;
  const wordmark = (
    <>
      <BrandMark size={26} />
      <p className="arche-logo">{label}</p>
    </>
  );
  return href.startsWith("/") ? (
    <Link href={href} aria-label={`${label} home`} className={classes}>
      {wordmark}
    </Link>
  ) : (
    <a href={href} aria-label={`${label} home`} className={classes}>
      {wordmark}
    </a>
  );
}
