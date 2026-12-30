import type { Metadata, Viewport } from "next";
import "@fontsource-variable/grenze-gotisch";
import "@fontsource/grenze/400.css";
import "@fontsource/grenze/500.css";
import "@fontsource/grenze/600.css";
import "./globals.css";

const description =
  "A portrait of Hera torn into eleven pieces, the skies of five gods and the gate of Olympus. A story of clouds that moves to your voice.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3210"),
  title: { default: "Nephele", template: "%s | Nephele" },
  description,
  openGraph: { title: "Nephele", description, locale: "en_GB", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#7fae9f", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
