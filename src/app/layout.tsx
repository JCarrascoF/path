import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Providers from "./providers";
import "./globals.css";

// Blocking pre-paint script: apply `html.dark` before first paint to avoid a
// light-theme flash on reload. Keeps the storage key (`path.theme`) and the
// media query (`(prefers-color-scheme: dark)`) in sync with `THEME_STORAGE_KEY`
// and `QUERY` in src/lib/theme.ts — change both together.
const THEME_INIT_SCRIPT = `(function(){try{var p=null;try{p=localStorage.getItem("path.theme")}catch(e){}var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})();`;

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Ground",
  description: "Gestor de documentación Markdown",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the script below mutates html.dark before
    // hydration; without it React would mismatch the server-rendered class.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
