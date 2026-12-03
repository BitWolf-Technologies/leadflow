import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "@fontsource-variable/inter";
import "./globals.css";
export const metadata: Metadata = {
  title: "LeadFlow — Every connection, a possibility.",
  description:
    "A complete CRM and business automation demonstration by BIT-WOLF. Capture, connect and convert with LeadFlow.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
