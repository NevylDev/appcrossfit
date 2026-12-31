import type { Metadata } from "next";
import "./globals.css";
import { buildRootMetadata } from "@/lib/seo/site";

export const metadata: Metadata = buildRootMetadata();

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
