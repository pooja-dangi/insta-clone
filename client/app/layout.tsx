import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Instagram Clone",
  description: "Simple Instagram-style app with auth, posts, likes, comments, and follow system",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="app-header">
            <div className="app-logo">MiniGram</div>
          </header>
          <main className="app-main">{children}</main>
        </div>
      </body>
    </html>
  );
}
