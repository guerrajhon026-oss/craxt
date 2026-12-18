import type { Metadata } from "next";
import { Manrope, Outfit } from "next/font/google";
import "./globals.css";

const body = Manrope({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
});

const display = Outfit({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Credito Ya — Crédito digital en Colombia",
  description:
    "Solicita tu crédito digital con Credito Ya. Verifica el saldo con una captura auténtica de tu app bancaria (mínimo $50.000 COP) y continúa por WhatsApp.",
  applicationName: "Credito Ya",
  robots: { index: true, follow: true },
  openGraph: {
    title: "Credito Ya — Crédito digital en Colombia",
    description:
      "Evaluación ágil, 100% digital. Verifica tu saldo y continúa el desembolso por WhatsApp.",
    locale: "es_CO",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className={`${body.variable} ${display.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
