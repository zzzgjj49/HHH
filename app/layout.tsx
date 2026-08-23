import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#131930",
};

const title = "JOB X-RAY | その求人、見えない条件まで確認しましたか？";
const description = "求人票を入れるだけ。AIが会社の公開情報まで調べ、はじめて就活する人が見落としやすい条件と面接で聞くべきことをやさしく整理します。";

export const metadata: Metadata = {
  metadataBase: new URL("https://job-x-ray.chuangchuang.chatgpt.site"),
  title,
  description,
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: { title, description, locale: "ja_JP", type: "website", images: [{ url: "/og-evidence.png", width: 1200, height: 630, alt: "JOB X-RAY — 求人票の、見えない条件まで。" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og-evidence.png"] },
  appleWebApp: { capable: true, title: "JOB X-RAY", statusBarStyle: "black-translucent" },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
