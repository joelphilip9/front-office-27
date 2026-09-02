import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Point Taken — Sports Intelligence",
  description: "Evidence-led daily sports research by Joel Philip.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
