import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeBona AI — Autonomous Coding IDE",
  description:
    "Autonomous AI coding workspace with timed work/rest intervals, live code editor, terminal, and real-time project preview.",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#07070b] text-zinc-100 selection:bg-purple-500/30 selection:text-cyan-200 font-sans">
        {children}
      </body>
    </html>
  );
}
