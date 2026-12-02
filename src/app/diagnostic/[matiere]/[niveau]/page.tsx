import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { FormulaireDepart } from "@/components/formulaire-depart";
import { chargerContenuJouable } from "@/lib/passation.ts";
import { estPrevu, matiere, niveau } from "@/lib/referentiel.ts";

/**
 * Page d'entrée d'un diagnostic (§9.1, §6.1).
 *
 * Elle dit ce qui attend l'élève *avant* qu'il commence : la durée, les
 * parties, ce qu'il a le droit d'utiliser. Un diagnostic se passe dans le
 * calme, et une page qui démarre le chronomètre sans prévenir est déjà un
 * mauvais départ.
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
  if (!m || !n || !estPrevu(cm, cn)) notFound();

  const diagnostic = await chargerContenuJouable(cm, cn);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <p className="mb-2 text-sm font-extrabold tracking-wide text-primaire uppercase">
          {n.libelleLong}
        </p>
        <h1 className="mb-6 text-[clamp(1.8rem,4vw,2.4rem)] font-black">
          Diagnostic de {m.libelle.toLowerCase()}
        </h1>

        {!diagnostic ? (
          <div className="rounded-carte border-2 border-soleil bg-soleil/10 p-5">
            <strong className="mb-1 block text-encre">
              Ce diagnostic n&apos;est pas encore ouvert
            </strong>
            <p className="text-sm">
              Son contenu est en cours de relecture. Écrivez à{" "}
              <a href="mailto:stages@parkours.fr" className="underline">
                stages@parkours.fr
              </a>{" "}
              si vous en avez besoin maintenant.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-carte mb-6 border-2 border-ligne bg-white/80 p-5">
              <p className="mb-4 text-sm">{diagnostic.consigneGenerale}</p>
              {diagnostic.materiel && (
                <p className="text-sm">
                  <strong className="text-encre">Matériel : </strong>
                  {diagnostic.materiel}
                </p>
              )}
            </div>

            <dl className="mb-6 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-bold tracking-wide text-texte uppercase">
                  Durée indicative
                </dt>
                <dd className="text-lg font-extrabold text-encre">
                  {diagnostic.dureeIndicativeMin} minutes
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold tracking-wide text-texte uppercase">
                  Parties
                </dt>
                <dd className="text-lg font-extrabold text-encre">
                  {diagnostic.parties.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold tracking-wide text-texte uppercase">
                  Questions
                </dt>
                <dd className="text-lg font-extrabold text-encre">
                  {diagnostic.parties.reduce((s, p) => s + p.questions.length, 0)}
                </dd>
              </div>
            </dl>

            <ol className="mb-8 flex flex-col gap-2">
              {diagnostic.parties.map((p) => (
                <li
                  key={p.id}
                  className="rounded-carte flex items-center justify-between gap-3 border border-ligne bg-white/60 px-4 py-2.5 text-sm"
                >
                  <span className="font-bold text-encre">
                    {p.ordre}. {p.titre}
                  </span>
                  <span className="shrink-0 text-xs text-texte">
                    {p.questions.length} questions
                    {p.dureeMin ? ` · ${p.dureeMin} min` : ""}
                  </span>
                </li>
              ))}
            </ol>

            <p className="mb-6 text-sm text-texte">
              Le temps indiqué est là pour se repérer : rien ne se bloque, et tu
              peux t&apos;interrompre et reprendre plus tard sur le même
              appareil.
            </p>

            <FormulaireDepart matiere={cm} niveau={cn} />
          </>
        )}
      </main>

      <PiedDePage />
    </div>
  );
}
