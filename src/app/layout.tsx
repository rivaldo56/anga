import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Anga · SchoolMedia AI", description: "AI-powered school marketing operations" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body suppressHydrationWarning>{children}</body></html>;
}
