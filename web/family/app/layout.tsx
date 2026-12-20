import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@mikraal/common/tokens.css";
import "@mikraal/common/mosaic.css";
import "./globals.css";
import { ServiceWorker } from "@/components/ServiceWorker";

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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${bricolage.variable} ${inter.variable}`}>
      <body>
        <div className="app-column">{children}</div>
        <ServiceWorker />
      </body>
    </html>
  );
}
