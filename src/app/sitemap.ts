import type { MetadataRoute } from "next";

import { urlSite } from "@/lib/site.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";

/**
 * `sitemap.xml` : l'accueil, les pages légales, et les diagnostics réellement
 * ouverts (§15).
 *
 * « Réellement ouverts » se lit dans `diagnostics_jouables`, pas dans
 * `diagnostics` : publier un sujet dont des questions attendent une relecture
 * ne l'ouvre pas (§4.4), et annoncer à un moteur de recherche une page qui
 * répond « pas encore ouvert » ne rend service à personne.
 *
 * Calculé à la requête plutôt qu'au build : un sitemap figé au déploiement
 * mentirait dès la première publication, et une base injoignable au build
 * ferait échouer le déploiement pour un fichier accessoire.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = urlSite();
  const maintenant = new Date();

  const pages: MetadataRoute.Sitemap = [
    { url: base, lastModified: maintenant, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/mentions-legales`, lastModified: maintenant, priority: 0.2 },
    { url: `${base}/confidentialite`, lastModified: maintenant, priority: 0.3 },
    { url: `${base}/cgu`, lastModified: maintenant, priority: 0.2 },
  ];

  try {
    const { data } = await createAdminClient()
      .from("diagnostics_jouables")
      .select("matiere, niveau");

    for (const d of data ?? []) {
      pages.push({
        url: `${base}/diagnostic/${d.matiere}/${d.niveau}`,
        lastModified: maintenant,
        changeFrequency: "monthly",
        priority: 0.8,
      });
    }
  } catch (erreur) {
    // Un sitemap amputé vaut mieux qu'une page d'erreur : les pages fixes
    // sont rendues quand même.
    console.error(`[sitemap] catalogue injoignable : ${String(erreur)}`);
  }

  return pages;
}
