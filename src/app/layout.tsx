import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const description =
  "Relaydesk demo. The widget cites Nimbus help articles. Staff inbox: staff@nimbus.demo / nimbus-demo.";

export const metadata: Metadata = {
  title: "Nimbus, product analytics",
  description,
  openGraph: {
    title: "Nimbus, product analytics",
    description,
    siteName: "Nimbus",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
