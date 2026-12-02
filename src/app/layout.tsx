import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Abas } from "./abas";

export const metadata: Metadata = {
  title: "Acampamento de Verão · Juv IPBSB",
  description: "Inscrições do Acampamento de Verão da Juventude da Igreja Presbiteriana de Brasília",
};

export const viewport: Viewport = { themeColor: "#14532d" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="bg-mata-800 text-white">
          <div className="mx-auto max-w-5xl px-4 pt-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mata-200">Juventude IPBSB</p>
            <h1 className="mt-1 text-2xl font-bold">Acampamento de Verão</h1>
            <Abas />
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="py-6 text-center text-xs text-slate-500">
          Igreja Presbiteriana de Brasília · Seus dados são tratados conforme a LGPD
        </footer>
      </body>
    </html>
  );
}
