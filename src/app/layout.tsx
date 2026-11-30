import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Providers from "./providers";
import "./globals.css";

// Blocking pre-paint script: apply `html.dark` before first paint to avoid a
// light-theme flash on reload. Keeps the storage key (`path.theme`) and the
// media query (`(prefers-color-scheme: dark)`) in sync with `THEME_STORAGE_KEY`
// and `QUERY` in src/lib/theme.ts — change both together.
const THEME_INIT_SCRIPT = `(function(){try{var p=null;try{p=localStorage.getItem("path.theme")}catch(e){}var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);var path=location.pathname;if(path.indexOf("/ground")===0)r.dataset.app="ground";else if(path.indexOf("/summit")===0)r.dataset.app="summit";else if(path.indexOf("/haze")===0)r.dataset.app="haze";}catch(e){}})();`;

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
  title: "Path",
  description: "Idea (Haze) → Documento (Ground) → Tareas (Summit)",
  appleWebApp: {
    capable: true,
    title: "Path",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f8f6" },
    { media: "(prefers-color-scheme: dark)", color: "#141312" },
  ],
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
