import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "CodeBona AI — Autonomous Coding Workspace",
    template: "%s | CodeBona AI",
  },
  description:
    "Describe what you want to build and let CodeBona AI plan it, write the code, run it, and preview it live. Autonomous coding workspace with timed work/rest sessions, VS Code sync, and M-Pesa payments. Start with a 30-minute free trial.",
  keywords: [
    "AI coding",
    "autonomous coding agent",
    "CodeBona AI",
    "coding workspace",
    "M-Pesa",
    "Kenya",
  ],
  authors: [{ name: "CodeBona AI" }],
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
    apple: "/icon-192.svg",
  },
  openGraph: {
    type: "website",
    title: "CodeBona AI — Autonomous Coding Workspace",
    description:
      "Describe what you want to build. CodeBona AI writes the code, runs it, and previews it live — with timed work/rest sessions and M-Pesa payments.",
    siteName: "CodeBona AI",
  },
  twitter: {
    card: "summary_large_image",
    title: "CodeBona AI — Autonomous Coding Workspace",
    description:
      "Describe what you want to build. CodeBona AI writes the code, runs it, and previews it live.",
  },
};

export const viewport: Viewport = {
  themeColor: "#07070b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#07070b] text-zinc-100 selection:bg-purple-500/30 selection:text-cyan-200 font-sans">
        {children}
      </body>
    </html>
  );
}
