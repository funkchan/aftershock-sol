import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aftershock | Solana market seismograph",
  description: "Map the shockwaves across the Solana ecosystem.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
