import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Galaxian",
  description: "A faithful recreation of the classic 1979 arcade game Galaxian",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
