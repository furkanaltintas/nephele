import Link from "next/link";

export function SiteNav({ home = false }: { home?: boolean }) {
  return (
    <header className={home ? "absolute inset-x-0 top-0 z-10" : "relative"}>
      <nav aria-label="Ana gezinme" className="flex items-baseline justify-between gap-4 px-[clamp(1.25rem,4.5vw,5rem)] py-5">
        {home ? (
          <span />
        ) : (
          <Link href="/" className="font-gotik text-[1.8rem] leading-none sm:text-[2.25rem] font-bold">
            Bulutname
          </Link>
        )}
        <ul className="flex gap-x-4 whitespace-nowrap max-sm:text-[1.2rem] sm:gap-x-6">
          <li>
            <Link href="/#ses" className="bag">
              Ses bırak
            </Link>
          </li>
          <li>
            <Link href="/defter" className="bag">
              Defter
            </Link>
          </li>
          <li>
            <Link href="/hakkinda" className="bag">
              Künye
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
