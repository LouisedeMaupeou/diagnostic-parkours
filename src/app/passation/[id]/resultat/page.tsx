import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { chargerResultat, nomCookie } from "@/lib/passation.ts";

/**
 * Bilan d'une passation — version de l'étape 3.
 *
 * Elle montre ce que la notation a produit : le score, les défis, la grille de
 * maîtrise et les cinq objectifs, tous figés à la soumission (§6.4). La mise
 * en forme complète — correction question par question, PDF, envoi à la
 * famille — vient à l'étape 4 ; ce qui est affiché ici est déjà la vérité du
 * bilan, pas un brouillon de calcul.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bilan du diagnostic — Parkours",
  robots: { index: false, follow: false },
};

const COULEUR = {
  maitrise: "var(--color-maitrise)",
  a_consolider: "var(--color-consolider)",
  non_maitrise: "var(--color-non-maitrise)",
} as const;

const LIBELLE = {
  maitrise: "Maîtrisé",
  a_consolider: "À consolider",
  non_maitrise: "Non maîtrisé",
} as const;

export default async function PageResultat({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const magasin = await cookies();
  const resultat = await chargerResultat(id, magasin.get(nomCookie(id))?.value);
  if (!resultat) notFound();

  const pourcentage =
    resultat.scoreMax > 0
      ? Math.round((resultat.score / resultat.scoreMax) * 100)
      : 0;
  const minutes = Math.round(resultat.secondesPassees / 60);

  const domaines = [...new Set(resultat.competences.map((c) => c.domaine))];
  const aRevoir = resultat.competences.filter((c) => c.niveau !== "maitrise").length;

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-6">
        <p className="mb-1 text-sm font-extrabold tracking-wide text-primaire uppercase">
          Bilan du diagnostic
        </p>
        <h1 className="mb-1 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          {resultat.elevePrenom} {resultat.eleveNom}
        </h1>
        <p className="mb-6 text-sm text-texte">
          {resultat.diagnosticTitre} — terminé en {minutes} minute
          {minutes > 1 ? "s" : ""}.
        </p>

        {/* ------------------------------------------------------------- */}
        <section className="rounded-carte mb-8 border-2 border-ligne bg-white/80 p-6">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-texte uppercase">
                Score
              </p>
              <p className="text-4xl font-black text-encre">
                {resultat.score}
                <span className="text-xl text-texte"> / {resultat.scoreMax}</span>
              </p>
              <p className="text-sm text-texte">{pourcentage} % de réussite</p>
            </div>
            {resultat.scoreDefiMax > 0 && (
              <div>
                <p className="text-xs font-bold tracking-wide text-texte uppercase">
                  Questions Défi
                </p>
                <p className="text-2xl font-black text-encre">
                  {resultat.scoreDefi}
                  <span className="text-base text-texte">
                    {" "}
                    / {resultat.scoreDefiMax}
                  </span>
                </p>
                <p className="text-sm text-texte">comptées à part</p>
              </div>
            )}
            <div>
              <p className="text-xs font-bold tracking-wide text-texte uppercase">
                Notions à revoir
              </p>
              <p className="text-2xl font-black text-encre">
                {aRevoir}
                <span className="text-base text-texte">
                  {" "}
                  / {resultat.competences.length}
                </span>
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-texte">
            Le score global compte moins que la suite : c&apos;est la grille par
            compétence qui dit où en est l&apos;élève.
          </p>
        </section>

        {/* ------------------------------------------------------------- */}
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-extrabold">
            {resultat.objectifs.length > 0
              ? `${resultat.objectifs.length} chapitre${resultat.objectifs.length > 1 ? "s" : ""} à revoir en priorité`
              : "Aucun chapitre prioritaire"}
          </h2>
          {resultat.objectifs.length === 0 ? (
            <p className="text-sm">
              Toutes les compétences évaluées sont maîtrisées. Les questions
              Défi sont une bonne piste pour aller plus loin.
            </p>
          ) : (
            <>
              <p className="mb-4 text-sm text-texte">
                Classés du plus urgent au moins urgent.
              </p>
              <ol className="flex flex-col gap-3">
                {resultat.objectifs.map((o) => (
                  <li
                    key={o.rang}
                    className="rounded-carte flex gap-4 border-2 border-ligne bg-white/80 p-4"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primaire text-sm font-black text-white">
                      {o.rang}
                    </span>
                    <div>
                      <p className="font-extrabold text-encre">{o.intitule}</p>
                      {o.pourquoi && (
                        <p className="mt-1 text-sm text-texte">{o.pourquoi}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>

        {/* ------------------------------------------------------------- */}
        <section className="mb-10">
          <h2 className="mb-4 text-xl font-extrabold">Compétence par compétence</h2>
          {domaines.map((domaine) => (
            <div key={domaine} className="mb-5">
              <h3 className="mb-2 text-sm font-extrabold tracking-wide text-texte uppercase">
                {domaine}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {resultat.competences
                  .filter((c) => c.domaine === domaine)
                  .map((c) => (
                    <li
                      key={c.libelle}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-ligne bg-white/70 px-4 py-2 text-sm"
                    >
                      <span className="text-encre">{c.libelle}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-texte">
                          {c.points} / {c.pointsMax}
                        </span>
                        {/* Jamais la couleur seule : toujours doublée du
                            libellé écrit, pour rester lisible par tous. */}
                        <span
                          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
                          style={{ backgroundColor: COULEUR[c.niveau] }}
                        >
                          {LIBELLE[c.niveau]}
                        </span>
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>

        <div className="rounded-carte border-2 border-soleil bg-soleil/10 p-5 text-sm">
          <strong className="mb-1 block text-encre">
            La suite arrive à l&apos;étape 4
          </strong>
          La correction question par question, le PDF téléchargeable et
          l&apos;envoi du bilan à la famille. Les résultats affichés ici sont
          déjà figés : ils ne changeront plus.
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}
