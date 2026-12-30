import { SiteNav } from "./SiteNav";

/** Hikâye dışındaki sayfaların tek ekranlık çerçevesi */
export function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="tek-ekran">
      <SiteNav />
      <main className="px-[clamp(1.25rem,4.5vw,5rem)] pt-[clamp(0.25rem,2.5vh,2.5rem)] pb-6">{children}</main>
    </div>
  );
}
