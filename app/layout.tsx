import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Favorite Moives — Movie collection",
  description: "Discover movies, save favorites, and share your collection.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
