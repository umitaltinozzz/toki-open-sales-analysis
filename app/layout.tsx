import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TOKİ Daire Fırsat Analizi",
  description: "TOKİ satış fiyatlarını mevcut piyasa referansıyla karşılaştıran analiz paneli",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
