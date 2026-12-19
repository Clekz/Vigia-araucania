import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans-ui",
});

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-display-ui",
});

export const metadata: Metadata = {
  title: "Vigía Araucanía — Radar Satelital de Incendios y Riesgo 30-30-30",
  description:
    "Monitoreo en tiempo real de focos de calor (NASA FIRMS VIIRS), propagación por viento y factor meteorológico 30-30-30 para la Región de La Araucanía, Chile.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAFAF7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-CL" className={`${inter.variable} ${archivo.variable}`}>
      <body className="font-sans antialiased bg-[#FAFAF7] text-[#18181B] selection:bg-[#C93B2B]/15 selection:text-[#18181B]">
        {children}
      </body>
    </html>
  );
}
