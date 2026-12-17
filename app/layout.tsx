import "./globals.css";
import type { Metadata, Viewport } from "next";
// Polices hébergées avec l'appli (pas d'appel à Google Fonts)
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/600.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "@fontsource/source-sans-3/700.css";

export const metadata: Metadata = {
  title: "Suivi sèche",
  description: "Programme de la semaine, séances à cocher et suivi du poids",
  appleWebApp: { capable: true, title: "Sèche", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#121614" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
