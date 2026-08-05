import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Gestão de Direitos de Imagem — Colégio Positivo",
    template: "%s · Gestão de Direitos de Imagem",
  },
  description:
    "Plataforma de gestão de termos de autorização de uso de imagem, eventos e fotografias.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
