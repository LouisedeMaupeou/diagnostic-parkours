import {
  NIVEAUX_MAITRISE,
  type BilanComplet,
  type QuestionCorrigee,
} from "@/lib/correction.ts";
import { Chantiers } from "@/components/chantiers";

/**
 * Le bilan à l'écran (§7.2).
 *
 * Il partage sa source de données avec le PDF (`bilan-pdf.tsx`) : même objet
 * `BilanComplet`, seule la mise en forme diffère. Aucun calcul ici — ce qui
 * s'affiche a été figé à la soumission.
 */

const paragraphes = (texte: string) =>
  texte.split(/\n{2,}/).map((p, i) => (
    <p key={i} className="mb-1.5 last:mb-0">
      {p}
    </p>
  ));

/** L'état d'une question en un mot, jamais par la seule couleur. */
function Etiquette({ question }: { question: QuestionCorrigee }) {
  const { texte, fond } = !question.aRepondu
    ? { texte: "Sans réponse", fond: "bg-ligne text-texte" }
    : question.correcte === null
      ? { texte: "Non noté", fond: "bg-ligne text-texte" }
      : question.correcte
        ? { texte: "Juste", fond: "bg-[color:var(--color-maitrise)] text-white" }
        : { texte: "À revoir", fond: "bg-[color:var(--color-non-maitrise)] text-white" };

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${fond}`}>
      {texte}
    </span>
  );
}

function Question({ question }: { question: QuestionCorrigee }) {
  const notees = question.champs.filter((c) => c.typeSaisie !== "libre");
  const redactions = question.champs.filter((c) => c.typeSaisie === "libre");

  return (
    <article
      className={`rounded-carte border-2 p-5 ${
        question.estDefi ? "border-soleil bg-soleil/5" : "border-ligne bg-white/80"
      }`}
    >
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-lg font-black text-encre">
          {question.numeroAffiche}
        </span>
        <Etiquette question={question} />
        {question.estDefi && (
          <span className="rounded-full bg-soleil/40 px-2.5 py-0.5 text-xs font-extrabold text-encre">
            Défi — compté à part
          </span>
        )}
        <span className="ml-auto text-xs text-texte">
          {question.points} / {question.pointsMax} pt
        </span>
      </header>

      <div className="mb-3 text-[0.95rem]">{paragraphes(question.enonce)}</div>

      {/* --- choix --- */}
      {question.options.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1">
          {question.options.map((o) => (
            <li
              key={o.lettre}
              className={`flex flex-wrap items-baseline gap-2 rounded-lg px-3 py-1.5 text-sm ${
                o.estCorrecte
                  ? "bg-[color:var(--color-maitrise)]/10 font-bold"
                  : o.choisie
                    ? "bg-[color:var(--color-non-maitrise)]/10"
                    : ""
              }`}
            >
              <span>
                <b>{o.lettre}.</b> {o.libelle}
              </span>
              {o.estCorrecte && (
                <span className="text-xs font-extrabold text-[color:var(--color-maitrise)]">
                  réponse attendue
                </span>
              )}
              {o.choisie && (
                <span className="text-xs font-extrabold text-texte">ta réponse</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* --- rangement --- */}
      {question.ordreAttendu.length > 0 && (
        <dl className="mb-3 text-sm">
          <dt className="text-xs font-bold tracking-wide text-texte uppercase">
            Ta réponse
          </dt>
          <dd className="mb-2">
            {question.ordreDonne.length > 0
              ? question.ordreDonne.join("  <  ")
              : "— rien n'a été rangé"}
          </dd>
          <dt className="text-xs font-bold tracking-wide text-texte uppercase">
            Réponse attendue
          </dt>
          <dd className="font-bold text-[color:var(--color-maitrise)]">
            {question.ordreAttendu.join("  <  ")}
          </dd>
        </dl>
      )}

      {/* --- saisies notées --- */}
      {notees.length > 0 && (
        <table className="mb-3 w-full text-sm">
          <thead>
            <tr className="text-xs tracking-wide text-texte uppercase">
              {notees.some((c) => c.libelle) && <th className="text-left font-bold">Question</th>}
              <th className="text-left font-bold">Ta réponse</th>
              <th className="text-left font-bold">Réponse attendue</th>
            </tr>
          </thead>
          <tbody>
            {notees.map((c, i) => (
              <tr key={i} className="border-t border-ligne">
                {notees.some((x) => x.libelle) && (
                  <td className="py-1.5 pr-3">{c.libelle ?? ""}</td>
                )}
                <td
                  className={`py-1.5 pr-3 font-bold ${
                    c.correcte
                      ? "text-[color:var(--color-maitrise)]"
                      : "text-[color:var(--color-non-maitrise)]"
                  }`}
                >
                  {c.saisie === "" ? "— sans réponse" : c.saisie}
                </td>
                <td className="py-1.5 font-bold text-encre">
                  {c.attendue}
                  {c.unite ? ` ${c.unite}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* --- rédactions, non notées --- */}
      {redactions.map((c, i) => (
        <div key={i} className="mb-3">
          <p className="text-xs font-bold tracking-wide text-texte uppercase">
            {c.libelle ?? "Ta rédaction"} — non noté
          </p>
          <p className="rounded-lg border border-ligne bg-fond-doux/60 px-3 py-2 text-sm italic">
            {c.saisie || "rien n'a été écrit"}
          </p>
        </div>
      ))}

      {question.explication && (
        <div className="rounded-lg bg-fond-doux/70 px-4 py-3 text-sm">
          <p className="mb-1 text-xs font-bold tracking-wide text-texte uppercase">
            Explication
          </p>
          {paragraphes(question.explication)}
        </div>
      )}

      {question.erreurRevelatrice && (
        <div className="mt-2 rounded-lg border-l-4 border-[color:var(--color-non-maitrise)] bg-[color:var(--color-non-maitrise)]/5 px-4 py-3 text-sm">
          <p className="mb-1 text-xs font-bold tracking-wide text-texte uppercase">
            L&apos;erreur à comprendre
          </p>
          {paragraphes(question.erreurRevelatrice)}
        </div>
      )}
    </article>
  );
}

export function Bilan({ bilan }: { bilan: BilanComplet }) {
  const pourcentage =
    bilan.scoreMax > 0 ? Math.round((bilan.score / bilan.scoreMax) * 100) : 0;
  const minutes = Math.max(1, Math.round(bilan.secondesPassees / 60));
  const domaines = [...new Set(bilan.competences.map((c) => c.domaine))];
  const aRevoir = bilan.competences.filter((c) => c.niveau !== "maitrise").length;
  const date = new Date(bilan.soumiseLe).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <>
      <p className="mb-1 text-sm font-extrabold tracking-wide text-primaire uppercase">
        Bilan du diagnostic
      </p>
      <h1 className="mb-1 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
        {bilan.elevePrenom} {bilan.eleveNom}
      </h1>
      <p className="mb-6 text-sm text-texte">
        {bilan.diagnosticTitre} — passé le {date}, en {minutes} minute
        {minutes > 1 ? "s" : ""}.
      </p>

      {/* ---------------------------------------------------------------- */}
      <section className="rounded-carte mb-8 border-2 border-ligne bg-white/80 p-6">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <p className="text-xs font-bold tracking-wide text-texte uppercase">
              Score
            </p>
            <p className="text-4xl font-black text-encre">
              {bilan.score}
              <span className="text-xl text-texte"> / {bilan.scoreMax}</span>
            </p>
            <p className="text-sm text-texte">{pourcentage} % de réussite</p>
          </div>
          {bilan.defisTotal > 0 && (
            <div>
              <p className="text-xs font-bold tracking-wide text-texte uppercase">
                Questions Défi
              </p>
              <p className="text-2xl font-black text-encre">
                {bilan.defisReussis}
                <span className="text-base text-texte"> / {bilan.defisTotal}</span>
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
                / {bilan.competences.length}
              </span>
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm text-texte">
          Le score global compte moins que la suite : c&apos;est la grille par
          compétence qui dit où en est l&apos;élève.
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      {bilan.chantiers.length > 0 ? (
        <Chantiers chantiers={bilan.chantiers} />
      ) : (
        // Bilan d'avant les chantiers, ou diagnostic qui n'en a pas encore :
        // les cinq objectifs, tels qu'ils ont été figés (§7.3 bis).
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-extrabold">
            {bilan.objectifs.length > 0
              ? `${bilan.objectifs.length} chapitre${bilan.objectifs.length > 1 ? "s" : ""} à revoir en priorité`
              : "Aucun chapitre prioritaire"}
          </h2>
          {bilan.objectifs.length === 0 ? (
            <p className="text-sm">
              Toutes les compétences évaluées sont maîtrisées. Les questions Défi
              sont une bonne piste pour aller plus loin.
            </p>
          ) : (
            <>
              <p className="mb-4 text-sm text-texte">
                Classés du plus urgent au moins urgent.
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
            </>
          )}
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      <section className="mb-10">
        <h2 className="mb-4 text-xl font-extrabold">Compétence par compétence</h2>
        {domaines.map((domaine) => (
          <div key={domaine} className="mb-5">
            <h3 className="mb-2 text-sm font-extrabold tracking-wide text-texte uppercase">
              {domaine}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {bilan.competences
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
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
                        style={{
                          backgroundColor: NIVEAUX_MAITRISE[c.niveau].couleur,
                        }}
                      >
                        {NIVEAUX_MAITRISE[c.niveau].libelle}
                      </span>
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>

      {/* ---------------------------------------------------------------- */}
      <section>
        <h2 className="mb-1 text-xl font-extrabold">Correction</h2>
        <p className="mb-6 text-sm text-texte">
          Question par question : ce qui a été répondu, ce qui était attendu, et
          pourquoi.
        </p>

        {bilan.parties.map((partie) => (
          <div key={partie.ordre} className="mb-8">
            <h3 className="mb-3 text-lg font-extrabold">
              Partie {partie.ordre} — {partie.titre}
            </h3>
            <div className="flex flex-col gap-4">
              {partie.questions.map((q, i) => (
                <div key={q.id}>
                  {q.section && q.section !== partie.questions[i - 1]?.section && (
                    <h4 className="mt-3 mb-2 text-sm font-extrabold tracking-wide text-texte uppercase">
                      {q.section}
                    </h4>
                  )}
                  <Question question={q} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
