import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Nav, NavBar } from "@/components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Butaca", template: "%s · Butaca" },
  description: "What we've watched, what we want to watch, and where to watch it.",
  appleWebApp: { capable: true, title: "Butaca", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0f",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <Suspense fallback={<NavBar pathname={null} />}>
          <Nav />
        </Suspense>
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pb-12 sm:pt-20">{children}</main>
      </body>
    </html>
  );
}
