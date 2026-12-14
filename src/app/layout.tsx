import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { TextOverrides } from "@/components/TextOverrides";
import { NavProgress } from "@/components/ui/pending";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ambrus Content Curator", template: "%s · Ambrus Content Curator" },
  description:
    "A scheduled, algorithm-free digest of the YouTube channels you choose. Short pages, no infinite scroll, and the content runs out.",
  applicationName: "Ambrus Content Curator",
  appleWebApp: { capable: true, title: "Curator", statusBarStyle: "default" },
  robots: { index: true, follow: true },
  // Proves to Google that the site belongs to its owner (Search Console, "HTML tag" method).
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#141514" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-bg text-text">
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {children}
        <TextOverrides />
      </body>
    </html>
  );
}
