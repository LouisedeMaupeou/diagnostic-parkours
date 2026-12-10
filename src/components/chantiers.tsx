import {
  STATUTS_CHANTIER,
  chantiersDansLOrdre,
  phraseLivret,
  type ChantierBilan,
} from "@/lib/correction.ts";

/**
 * Les chantiers d'un bilan (§7.3), pour l'écran de la famille et pour la
 * fiche élève du professeur.
 *
 * La famille lit chaque chantier, son taux de réussite et son statut. Le
 * détail réservé au personnel — questions ratées, pages du livret Parkours —
 * ne s'affiche que s'il est **présent dans l'objet**, et il n'y est que si le
 * bilan a été ouvert par le personnel (`correction.ts`). Ce composant ne
 * décide donc rien : une famille ne peut pas voir ce qu'on ne lui a pas
 * envoyé.
 *
 * Aucun calcul ici : statuts, rangs et pourcentages ont été figés à la
 * soumission.
 */
export function Chantiers({ chantiers }: { chantiers: ChantierBilan[] }) {
  const priorites = chantiers.filter((c) => c.statut === "priorite").length;

  return (
    <section className="mb-10">
      <h2 className="mb-1 text-xl font-extrabold">
        {priorites > 0
          ? `${priorites} chantier${priorites > 1 ? "s" : ""} à travailler en priorité`
          : "Aucun chantier à travailler en priorité"}
      </h2>
      <p className="mb-4 max-w-[62ch] text-sm text-texte">
        Les notions du diagnostic sont regroupées en grands chantiers. Un
        chantier n&apos;est prioritaire que si plusieurs questions le montrent :
        une seule erreur peut être une étourderie, il est alors simplement à
        surveiller.
      </p>

      <ul className="flex flex-col gap-3">
        {chantiersDansLOrdre(chantiers).map((c) => (
          <Chantier key={c.libelle} chantier={c} />
        ))}
      </ul>
    </section>
  );
}

function Chantier({ chantier: c }: { chantier: ChantierBilan }) {
  const statut = STATUTS_CHANTIER[c.statut];
  const livret = c.personnel ? phraseLivret(c.personnel.livretPages) : null;
  const erreurs = (c.personnel?.questionsRatees ?? []).filter(
    (q) => q.erreurRevelatrice,
  );

  return (
    <li
      className={`rounded-carte border-2 bg-white/80 p-4 ${
        c.statut === "priorite" ? "border-[color:var(--color-non-maitrise)]/40" : "border-ligne"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3">
          {c.rang !== null && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primaire text-sm font-black text-white">
              {c.rang}
            </span>
          )}
          <span className="font-extrabold text-encre">{c.libelle}</span>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-sm font-bold text-encre">
            {c.pourcentage}&nbsp;%
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
            style={{ backgroundColor: statut.couleur }}
          >
            {statut.libelle}
          </span>
        </span>
      </div>
      <p className="mt-1 text-xs text-texte">
        {c.questionsEvaluees - c.questionsRatees} question
        {c.questionsEvaluees - c.questionsRatees > 1 ? "s" : ""} réussie
        {c.questionsEvaluees - c.questionsRatees > 1 ? "s" : ""} sur{" "}
        {c.questionsEvaluees}
      </p>

      {/* --- réservé au personnel : absent de l'objet pour une famille --- */}
      {c.personnel && c.statut !== "acquis" && (
        <div className="mt-3 rounded-xl bg-fond-doux p-3 text-sm">
          <p className="mb-1 text-xs font-bold tracking-wide text-texte uppercase">
            Pour le tuteur
          </p>
          {c.personnel.questionsRatees.length > 0 && (
            <p className="text-encre">
              Questions ratées :{" "}
              {c.personnel.questionsRatees.map((q) => q.reference).join(", ")}
            </p>
          )}
          {erreurs.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-texte">
              {erreurs.map((q) => (
                <li key={q.reference}>
                  <b className="text-encre">{q.reference}</b> —{" "}
                  {q.erreurRevelatrice}
                </li>
              ))}
            </ul>
          )}
          {livret && <p className="mt-2 font-bold text-encre">{livret}</p>}
        </div>
      )}
    </li>
  );
}
