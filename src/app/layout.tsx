import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";

// Body: a clear, slightly warm grotesque that stays readable for a stressed student.
const body = Instrument_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

// Display: stadium-scoreboard lettering, for the relay. Headings and big numbers only.
const display = Big_Shoulders({
  variable: "--font-scoreboard",
  subsets: ["latin"],
  weight: ["600", "800", "900"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Baton",
  description: "Turn one disclosure into consented, need-to-know routes to the right campus offices.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#edf0f3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
