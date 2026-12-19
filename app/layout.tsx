import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Vigía Araucanía — Radar de Focos de Calor y Riesgo 30-30-30",
  description:
    "Monitoreo en tiempo real de focos de calor satelitales (NASA FIRMS VIIRS), proyección de humo por viento y semáforo meteorológico 30-30-30 para la Región de La Araucanía, Chile.",
  keywords: [
    "incendios forestales",
    "La Araucanía",
    "Temuco",
    "Malleco",
    "Cautín",
    "NASA FIRMS",
    "factor 30-30-30",
    "CONAF",
    "SENAPRED",
    "radar de focos",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8fafc",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-CL" className={inter.variable}>
      <body className="font-sans antialiased bg-slate-50 text-slate-900 selection:bg-orange-100 selection:text-orange-950">
        {children}
      </body>
    </html>
  );
}
