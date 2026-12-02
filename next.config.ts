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
        ],
      },
    ];
  },
};

export default nextConfig;
