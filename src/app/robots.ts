import type { MetadataRoute } from "next";

import { urlSite } from "@/lib/site.ts";

/**
 * `robots.txt` (specs §13, §15).
 *
 * Les pages privées portent déjà `robots: { index: false }` dans leur
 * métadonnée, mais cela ne couvre ni le PDF d'un bilan, qui est une route et
 * non une page, ni une page qu'on ajouterait en oubliant la ligne. Le fichier,
 * lui, raisonne par chemin : tout ce qui touche à un enfant est écarté en
 * bloc.
 *
 * Un robot qui respecte le fichier n'ira pas ; un robot qui ne le respecte pas
 * n'irait pas plus loin pour autant, parce qu'il faudrait de surcroît le jeton
 * du lien ou une session (§8.2, §10). Ce fichier est une politesse, pas une
 * protection — la protection est ailleurs.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/d/", // liens de diagnostic personnels
          "/passation/", // passations et bilans, PDF compris
          "/professeur", // recherche et fiches élèves
          "/admin", // administration
          "/mes-diagnostics", // espace famille
          "/connexion",
          "/mot-de-passe-oublie",
          "/nouveau-mot-de-passe",
          "/auth/",
          "/health",
        ],
      },
    ],
    sitemap: `${urlSite()}/sitemap.xml`,
  };
}
