import type { MetadataRoute } from "next";

// « Ajouter à l'écran d'accueil » : icône, couleurs et ouverture plein écran
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Suivi sèche",
    short_name: "Sèche",
    description: "Programme de la semaine, séances à cocher et suivi du poids",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f3f4f1",
    theme_color: "#0f6b5c",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
