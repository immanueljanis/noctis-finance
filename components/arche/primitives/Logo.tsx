import Link from "next/link";

export function Logo({
  className = "",
  href = "#hero",
  label = "NOCTIS",
}: {
  className?: string;
  href?: string;
  label?: string;
}) {
  const classes = `flex w-[140px] shrink-0 items-center text-black ${className}`;
  const wordmark = <p className="arche-logo">{label}</p>;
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
