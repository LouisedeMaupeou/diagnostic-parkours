import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";
import { BandeauCookies } from "@/components/bandeau-cookies";

// next/font télécharge et sert la police depuis notre propre domaine : charger
// une police depuis fonts.googleapis.com transmettrait l'IP du visiteur à
// Google avant tout consentement — précisément ce que le bandeau cookies est
// censé éviter (§13).
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["500", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Diagnostic Parkours — où en est votre enfant en maths et en français ?",
  description:
    "Un test de positionnement de 30 minutes, de la 6ème à la Terminale, corrigé automatiquement : la maîtrise compétence par compétence et les cinq chapitres à revoir en priorité.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${nunito.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <BandeauCookies />
      </body>
    </html>
  );
}
