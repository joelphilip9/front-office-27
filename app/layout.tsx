import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Front Office 27",
  description: "A basketball franchise simulation by Joel Philip.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
