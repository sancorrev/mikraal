import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { LocaleProvider } from "@/components/Texts";
import { catalogue, preferredLocale } from "@/lib/i18n";
import "./globals.css";

const bricolage = localFont({
  src: "./fonts/BricolageGrotesque.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

const inter = localFont({ src: "./fonts/Inter.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: catalogue.text("app.title", "es-ES"),
  icons: { icon: "/brand/mikraal-icono-app-morado.svg" },
  formatDetection: { telephone: false },
  // Nothing here is for search engines, and addresses do not travel to other sites.
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

// No maximum-scale or user-scalable: zoom is never blocked.
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light dark" };

/** Reading the request's language also makes every page dynamic, so Next answers all of them with `no-store`. */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = preferredLocale((await headers()).get("accept-language"));
  return (
    <html lang={catalogue.documentLanguage(locale)} className={`${bricolage.variable} ${inter.variable}`}>
      <body>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
