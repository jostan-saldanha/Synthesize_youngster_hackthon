import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PSI_02 — 7-Channel FPGA Data Acquisition System",
  description:
    "Industrial real-time data acquisition and monitoring dashboard for the PSI_02 FPGA DAQ System. SYNTHESIZE 2026 | Team Youngstars.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="font-sans bg-[#F4F6F8] text-ink antialiased overflow-hidden"
      >
        {children}
      </body>
    </html>
  );
}
