import Link from "next/link";

import { NIVEAUX_MAITRISE, type BilanComplet } from "@/lib/correction.ts";
import type { PassationTrouvee } from "@/lib/personnel.ts";
import { Chantiers } from "@/components/chantiers";
import {
  dureeLisible,
  redactionsNonNotees,
  scoresParPartie,
} from "@/lib/synthese.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";

/**
 * La fiche élève, telle que la voit un professeur (specs §10).
 *
 * Elle ne reprend pas le bilan de la famille : celui-ci explique chaque
 * question à l'élève, ce qui est le bon registre pour lui et un mauvais pour
 * préparer un cours. La fiche répond à une autre question — **par où
 * commencer** : la partie du sujet qui a décroché, les chantiers à
 * travailler avec les pages du livret Parkours (ou, pour un bilan d'avant les
 * chantiers, les cinq objectifs), les compétences à reprendre, et ce que
 * l'enfant a écrit de sa main.
 *
 * La correction question par question reste à un clic, par le même écran que
 * celui de la famille : deux présentations d'un même bilan suffisent, une
 * troisième finirait par en dire autre chose.
 *
 * Aucun calcul ici : tout vient de `correction.ts` et de `synthese.ts`.
 */

const pourcentage = (points: number, max: number) =>
  max > 0 ? Math.round((points / max) * 100) : null;

const dateLongue = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** Une barre de niveau, toujours doublée d'un pourcentage écrit (§6.2). */
function Barre({ part }: { part: number | null }) {
  const couleur =
    part === null
      ? "var(--color-ligne)"
      : part >= 75
        ? "var(--color-maitrise)"
        : part >= 50
          ? "var(--color-consolider)"
          : "var(--color-non-maitrise)";

  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-ligne"
      aria-hidden="true"
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${part ?? 0}%`, background: couleur }}
      />
    </div>
  );
}

export function FicheEleve({
  bilan,
  autres,
  consultations,
}: {
  bilan: BilanComplet;
  autres: PassationTrouvee[];
  consultations: { nombre: number; derniereLe: string | null };
}) {
  const parties = scoresParPartie(bilan.parties);
  const redactions = redactionsNonNotees(bilan.parties);
  const global = pourcentage(bilan.score, bilan.scoreMax);

  const domaines = [...new Set(bilan.competences.map((c) => c.domaine))];
  const aReprendre = bilan.competences.filter(
    (c) => c.niveau !== "maitrise",
  ).length;

  const m = trouverMatiere(bilan.matiere);
  const n = trouverNiveau(bilan.niveau);

  return (
    <>
      {/* ------------------------------------------------ identité et score */}
      <header className="mb-8">
        <p className="mb-1 text-sm font-bold tracking-wide text-texte uppercase">
          Fiche élève
        </p>
        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          {bilan.elevePrenom} {bilan.eleveNom}
        </h1>
        <p className="text-sm text-texte">
          {m?.libelle ?? bilan.matiere} — {n?.libelleLong ?? bilan.niveau} ·
          diagnostic passé le {dateLongue(bilan.soumiseLe)} ·{" "}
          {dureeLisible(bilan.secondesPassees)} de travail
        </p>
      </header>

      <section className="rounded-carte mb-8 flex flex-wrap items-center gap-8 border-2 border-ligne bg-white/80 p-6">
        <div>
          <p className="text-[2.6rem] leading-none font-black text-encre">
            {global}&nbsp;%
          </p>
          <p className="text-sm text-texte">
            {bilan.score} / {bilan.scoreMax} points
          </p>
        </div>
        <div className="border-ligne sm:border-l sm:pl-8">
          <p className="text-lg font-extrabold text-encre">
            {aReprendre} compétence{aReprendre > 1 ? "s" : ""} à reprendre
          </p>
          <p className="text-sm text-texte">
            sur {bilan.competences.length} évaluées
          </p>
        </div>
        {bilan.defisTotal > 0 && (
          <div className="border-ligne sm:border-l sm:pl-8">
            <p className="text-lg font-extrabold text-encre">
              {bilan.defisReussis} / {bilan.defisTotal} défi
              {bilan.defisTotal > 1 ? "s" : ""}
            </p>
            <p className="text-sm text-texte">comptés hors score</p>
          </div>
        )}
      </section>

      {/* ------------------------------------------------- score par partie */}
      <section className="mb-10">
        <h2 className="mb-1 text-xl font-extrabold text-encre">
          Où ça se joue
        </h2>
        <p className="mb-4 max-w-[62ch] text-sm text-texte">
          Le score de chaque partie du sujet. Les défis en sont exclus, comme
          ils le sont du score global.
        </p>

        <ul className="flex flex-col gap-3">
          {parties.map((p) => (
            <li key={p.ordre} className="rounded-carte border-2 border-ligne bg-white/80 p-4">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
                <span className="font-extrabold text-encre">{p.titre}</span>
                <span className="text-sm text-texte">
                  {p.pourcentage === null ? (
                    "non noté"
                  ) : (
                    <>
                      <b className="text-encre">{p.pourcentage}&nbsp;%</b> —{" "}
                      {p.points} / {p.pointsMax} pt
                    </>
                  )}
                </span>
              </div>
              <Barre part={p.pourcentage} />
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------- chantiers, ou les cinq objectifs */}
      {bilan.chantiers.length > 0 ? (
        <Chantiers chantiers={bilan.chantiers} />
      ) : (
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-extrabold text-encre">
            Les {bilan.objectifs.length} objectifs
          </h2>
          <p className="mb-4 max-w-[62ch] text-sm text-texte">
            Dans l&apos;ordre de priorité, tels qu&apos;ils ont été figés à la
            soumission. C&apos;est ce que la famille a lu.
          </p>

          <ol className="flex flex-col gap-3">
            {bilan.objectifs.map((o) => (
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
        </section>
      )}

      {/* --------------------------------------------- grille par compétence */}
      <section className="mb-10">
        <h2 className="mb-1 text-xl font-extrabold text-encre">
          Compétence par compétence
        </h2>
        <p className="mb-4 max-w-[62ch] text-sm text-texte">
          Le niveau de maîtrise est écrit, jamais seulement coloré.
        </p>

        {domaines.map((domaine) => (
          <div key={domaine} className="mb-5">
            <h3 className="mb-2 text-sm font-bold tracking-wide text-texte uppercase">
              {domaine}
            </h3>
            <table className="w-full border-collapse text-sm">
              <tbody>
                {bilan.competences
                  .filter((c) => c.domaine === domaine)
                  .map((c) => (
                    <tr key={c.libelle} className="border-t border-ligne">
                      <td className="py-2 pr-3">{c.libelle}</td>
                      <td className="w-20 py-2 pr-3 text-right whitespace-nowrap text-texte">
                        {c.points} / {c.pointsMax}
                      </td>
                      <td className="w-36 py-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
                          style={{
                            background: NIVEAUX_MAITRISE[c.niveau].couleur,
                          }}
                        >
                          {NIVEAUX_MAITRISE[c.niveau].libelle}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* ------------------------------------------------------- rédactions */}
      <section className="mb-10">
        <h2 className="mb-1 text-xl font-extrabold text-encre">
          Ce que l&apos;élève a rédigé
        </h2>
        <p className="mb-4 max-w-[62ch] text-sm text-texte">
          Les zones de rédaction ne sont pas notées : aucune machine ne juge
          une démarche. Elles se lisent.
        </p>

        {redactions.length === 0 ? (
          <p className="rounded-carte border-2 border-ligne bg-white/80 p-4 text-sm">
            Aucune zone de rédaction remplie.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {redactions.map((r, i) => (
              <li
                key={i}
                className="rounded-carte border-2 border-ligne bg-fond-doux p-4"
              >
                <p className="mb-1 text-xs font-bold tracking-wide text-texte uppercase">
                  {r.partie} · question {r.numeroAffiche}
                  {r.consigne ? ` — ${r.consigne}` : ""}
                </p>
                <p className="text-[0.95rem] whitespace-pre-line text-encre">
                  {r.texte}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------------------------------------------- correction et autres passations */}
      <section className="rounded-carte mb-8 border-2 border-ligne bg-white/70 p-6">
        <h2 className="mb-2 text-lg font-extrabold text-encre">
          Aller plus loin
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/passation/${bilan.passationId}/resultat`}
            className="inline-flex cursor-pointer items-center rounded-full bg-primaire px-6 py-3 text-sm font-extrabold text-white no-underline transition hover:bg-primaire-fonce"
          >
            Correction question par question
          </Link>
          <a
            href={`/passation/${bilan.passationId}/resultat/pdf`}
            className="inline-flex cursor-pointer items-center rounded-full border-2 border-ligne px-6 py-3 text-sm font-bold text-encre no-underline transition hover:bg-fond-doux"
          >
            Télécharger le bilan (PDF)
          </a>
        </div>
      </section>

      {autres.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-extrabold text-encre">
            Les autres diagnostics de cet élève
          </h2>
          <p className="mb-4 max-w-[62ch] text-sm text-texte">
            Rapprochés sur le prénom et le nom saisis, ou sur l&apos;enfant
            déclaré par la famille.
          </p>
          <ul className="flex flex-col gap-2">
            {autres.map((a) => {
              const part =
                a.score !== null && a.scoreMax
                  ? Math.round((a.score / a.scoreMax) * 100)
                  : null;
              return (
                <li
                  key={a.passationId}
                  className="rounded-carte border-2 border-ligne bg-white/80"
                >
                  <Link
                    href={`/professeur/passation/${a.passationId}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm no-underline"
                  >
                    <span className="font-bold text-encre">
                      {trouverMatiere(a.matiere)?.libelle ?? a.matiere} —{" "}
                      {trouverNiveau(a.niveau)?.libelle ?? a.niveau}
                    </span>
                    <span className="text-texte">
                      {a.soumiseLe
                        ? `${part} % le ${new Date(a.soumiseLe).toLocaleDateString("fr-FR")}`
                        : "commencé, pas terminé"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p className="mb-4 text-xs text-texte">
        Votre consultation vient d&apos;être enregistrée (§10) —{" "}
        {consultations.nombre <= 1
          ? "c'est la première ouverture de cette fiche par l'équipe."
          : `${consultations.nombre} ouvertures par l'équipe au total, celle-ci comprise.`}{" "}
        Les résultats sont figés : ni le professeur ni l&apos;administrateur ne
        peuvent modifier une réponse ou supprimer une passation depuis cet
        écran.
      </p>
    </>
  );
}
