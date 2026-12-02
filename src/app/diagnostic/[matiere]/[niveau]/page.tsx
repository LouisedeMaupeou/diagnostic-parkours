import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BoutonLien } from "@/components/bouton";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { estPrevu, matiere, niveau } from "@/lib/referentiel";

/**
 * Page d'entrée d'un diagnostic (§9.1).
 *
 * À l'étape 1, elle n'affiche que la fiche du diagnostic : le moteur de
 * passation arrive à l'étape 3, et le contenu des sujets à l'étape 2. Elle
 * existe dès maintenant pour que la navigation de l'accueil soit complète et
 * qu'une URL de diagnostic ne tombe jamais sur une erreur.
 */
type Params = { matiere: string; niveau: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { matiere: cm, niveau: cn } = await params;
  const m = matiere(cm);
  const n = niveau(cn);
  if (!m || !n) return { title: "Diagnostic introuvable" };
  return {
    title: `Diagnostic de ${m.libelle.toLowerCase()} — ${n.libelleLong} | Parkours`,
  };
}

export default async function PageDiagnostic({
  params,
}: {
  params: Promise<Params>;
}) {
  const { matiere: cm, niveau: cn } = await params;
  const m = matiere(cm);
  const n = niveau(cn);

  // Une combinaison inconnue ou pas encore ouverte n'existe pas : mieux vaut un
  // 404 franc qu'une page qui laisse espérer un diagnostic absent.
  if (!m || !n || !estPrevu(cm, cn)) notFound();

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <p className="mb-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          {n.libelleLong}
        </p>
        <h1 className="mb-4 text-[clamp(1.8rem,4vw,2.4rem)] font-black">
          Diagnostic de {m.libelle.toLowerCase()}
        </h1>

        <div className="rounded-carte border-2 border-soleil bg-soleil/10 p-5">
          <strong className="mb-1 block text-encre">
            Ce diagnostic n&apos;est pas encore jouable
          </strong>
          <p className="text-sm">
            Le socle du site est en place (étape 1). L&apos;intégration des
            sujets vient à l&apos;étape 2, et le déroulé des questions à
            l&apos;étape 3. Cette page accueillera alors la consigne générale, la
            durée, et le bouton pour commencer.
          </p>
        </div>

        <div className="mt-8">
          <BoutonLien href="/" variante="discret">
            Retour à l&apos;accueil
          </BoutonLien>
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}
