import type { Metadata, Viewport } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import "./globals.css";
import "./mobile.css";

const display = Big_Shoulders({ variable: "--font-display-face", subsets: ["latin"], weight: ["800", "900"] });
const body = Archivo({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Modo Albiceleste",
  description: "Spot · Snap · Score — the 2027 hunt for Argentina football sightings. The more random, the more points.",
  applicationName: "Modo Albiceleste",
  // Saved to the iPhone Home Screen, it opens full screen with no Safari bars. The header pads for the status bar.
  appleWebApp: { capable: true, title: "Albiceleste", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  // Older iPhones only read the apple- tag, newer ones the manifest; send both.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = { themeColor: "#0b1f3f", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
