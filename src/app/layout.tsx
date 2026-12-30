import type { Metadata, Viewport } from "next";
import "@fontsource-variable/grenze-gotisch";
import "@fontsource/grenze/400.css";
import "@fontsource/grenze/500.css";
import "@fontsource/grenze/600.css";
import "./globals.css";

const description =
  "Hera’nın on bir parçaya ayrılmış portresi, beş tanrının göğü ve Olympos’un kapısı. Sesinle oynayan bir bulut hikâyesi.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3210"),
  title: { default: "Bulutname", template: "%s | Bulutname" },
  description,
  openGraph: { title: "Bulutname", description, locale: "tr_TR", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#7fae9f", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
