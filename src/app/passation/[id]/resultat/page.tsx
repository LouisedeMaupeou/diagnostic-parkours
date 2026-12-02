import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { Bilan } from "@/components/bilan";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { chargerBilanComplet } from "@/lib/correction.ts";
import { nomCookie } from "@/lib/passation.ts";

/**
 * Le bilan d'une passation soumise (§7.2).
 *
 * L'accès tient au jeton déposé dans le cookie au démarrage : l'identifiant
 * seul ne suffit pas à lire le bilan d'un autre élève.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bilan du diagnostic — Parkours",
  robots: { index: false, follow: false },
};

export default async function PageResultat({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const magasin = await cookies();
  const bilan = await chargerBilanComplet(id, magasin.get(nomCookie(id))?.value);
  if (!bilan) notFound();

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-1 flex-col px-[22px]">
      <Entete
        droite={
          <a
            href={`/passation/${id}/resultat/pdf`}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre no-underline transition hover:bg-fond-doux"
          >
            Télécharger le bilan (PDF)
          </a>
        }
      />

      <main className="flex-1 py-6">
        <Bilan bilan={bilan} />

        <p className="mt-10 text-sm text-texte">
          Ce bilan est figé : il ne changera plus, même si le sujet est corrigé
          plus tard. Conservez le lien, il reste valable un an.
        </p>
      </main>

      <PiedDePage />
    </div>
  );
}
