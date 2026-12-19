import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans-ui",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-mono-tech",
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
    <html
      lang="es-CL"
      className={`${ibmPlexSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased bg-[#FAFAF7] text-[#18181B] selection:bg-[#C93B2B]/15 selection:text-[#18181B]">
        {children}
      </body>
    </html>
  );
}
