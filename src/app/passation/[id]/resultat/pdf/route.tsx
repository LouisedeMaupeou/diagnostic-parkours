import { cookies } from "next/headers";
import { renderToBuffer } from "@react-pdf/renderer";

import { BilanPdf } from "@/components/bilan-pdf";
import { chargerBilanComplet } from "@/lib/correction.ts";
import { nomCookie } from "@/lib/passation.ts";

/**
 * Le bilan en PDF (§7.2).
 *
 * Même porte d'entrée que l'écran : le jeton du cookie. Un bilan d'enfant ne
 * doit pas devenir téléchargeable par quiconque connaît un identifiant.
 */
export const dynamic = "force-dynamic";

/** `prenom-nom-matiere.pdf`, sans accent ni espace, pour tous les systèmes. */
function nomFichier(prenom: string, nom: string, matiere: string) {
  const plier = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
  return `diagnostic-${plier(matiere)}-${plier(prenom)}-${plier(nom)}.pdf`;
}

export async function GET(
  _requete: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const magasin = await cookies();
  const bilan = await chargerBilanComplet(id, magasin.get(nomCookie(id))?.value);

  if (!bilan) {
    return new Response("Bilan introuvable.", { status: 404 });
  }

  const pdf = await renderToBuffer(<BilanPdf bilan={bilan} />);

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nomFichier(
        bilan.elevePrenom,
        bilan.eleveNom,
        bilan.matiere,
      )}"`,
      // Un bilan n'est pas une page publique : pas de cache partagé.
      "Cache-Control": "private, no-store",
    },
  });
}
