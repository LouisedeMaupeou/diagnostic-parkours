import type { NextConfig } from "next";
import { verifierEnvironnement } from "./src/lib/env";

// Exécuté au build : une configuration incomplète doit arrêter le déploiement,
// pas se découvrir le jour où une famille n'a jamais reçu son lien de
// diagnostic (§15).
verifierEnvironnement();

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:chemin*",
        headers: [
          // Le jeton d'un lien de diagnostic voyage dans l'URL (§8) : aucun
          // referer ne doit partir vers un tiers avec le chemin complet.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          // Deux ans, sous-domaines compris. Le service n'existe qu'en HTTPS ;
          // sans cet en-tête, la toute première visite tapée à la main part en
          // clair, et c'est celle qui porte parfois le jeton d'un lien (§8.2).
          // Pas de `preload` : c'est un engagement difficile à défaire, et il
          // vaut d'être pris par le propriétaire du domaine, pas par un build.
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          // Volontairement sans `script-src` ni `default-src` : les en-têtes
          // ci-dessous sont ceux qui ne peuvent rien casser, et ils ferment
          // les détournements les plus bêtes — une balise `<base>` injectée,
          // un plugin, une mise en cadre, un formulaire repointé ailleurs.
          // Une politique sur les scripts demande des nonces sur tout le rendu
          // de Next : elle viendra, mesurée, pas glissée dans un déploiement.
          {
            key: "Content-Security-Policy",
            value: [
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'none'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
