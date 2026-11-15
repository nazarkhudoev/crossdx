import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource/roboto/100.css";
import "@fontsource/roboto/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CrossDx", template: "%s · CrossDx" },
  description: "Get a second opinion from international medical specialists and manage your medical data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
