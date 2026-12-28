import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@mikraal/common/tokens.css";
import "@mikraal/common/mosaic.css";
import "./globals.css";
import { documentLanguage } from "@mikraal/common/i18n";
import { KeyboardInset } from "@/components/KeyboardInset";
import { LocaleProvider } from "@/components/Locale";
import { RouteWatch } from "@/components/RouteWatch";
import { ServiceWorker } from "@/components/ServiceWorker";
import { getLocale } from "@/lib/locale-server";

const bricolage = localFont({
  src: "./fonts/BricolageGrotesque.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/Inter.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "mikraal",
  description: "Tu grupo scout, en el bolsillo",
  applicationName: "mikraal",
  appleWebApp: { capable: true, title: "mikraal", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icono-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon-180.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

// No maximum-scale or user-scalable: zoom is never blocked.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
  colorScheme: "light",
  // Android: the keyboard shrinks the page, so the fixed action stays above it. iPhone: see KeyboardInset.
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={documentLanguage(locale)} data-locale={locale} className={`${bricolage.variable} ${inter.variable}`}>
      <body>
        <LocaleProvider locale={locale}>
          <div className="app-column">{children}</div>
        </LocaleProvider>
        <KeyboardInset />
        <RouteWatch />
        <ServiceWorker />
      </body>
    </html>
  );
}
