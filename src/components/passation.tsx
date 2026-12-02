"use client";

import { useCallback, useRef, useState, useTransition } from "react";

import {
  sauvegarderChamp,
  sauvegarderChoix,
  sauvegarderOrdre,
  terminer,
} from "@/app/passation/[id]/actions";
import type { DiagnosticJouable, QuestionJouable } from "@/lib/passation";
import type { ReponseSaisie } from "@/lib/notation";

/**
 * Le moteur de passation (§6.2).
 *
 * Trois partis pris d'interface :
 *
 *  - **une partie par écran**, avec son texte support toujours visible ;
 *  - **aucun compte à rebours** : la durée est indicative, et un élève de CM2
 *    ne doit pas être mis en échec par une horloge ;
 *  - **sauvegarde à chaque saisie**, pour qu'une page fermée par accident ne
 *    coûte rien (§6.3).
 *
 * Ce composant ne connaît aucune bonne réponse : le serveur ne lui en envoie
 * aucune, et la notation a lieu à la soumission (§4.2).
 */

const CHAMP =
  "rounded-xl border-2 border-ligne bg-white px-3 py-2 text-base text-encre outline-none focus:border-primaire";

type Props = {
  passationId: string;
  elevePrenom: string;
  diagnostic: DiagnosticJouable;
  reponsesInitiales: Record<string, ReponseSaisie>;
};

export function Passation({
  passationId,
  elevePrenom,
  diagnostic,
  reponsesInitiales,
}: Props) {
  const [indexPartie, setIndexPartie] = useState(0);
  const [reponses, setReponses] = useState(reponsesInitiales);
  const [etatSauvegarde, setEtatSauvegarde] = useState<"repos" | "en-cours" | "erreur">("repos");
  const [confirmation, setConfirmation] = useState(false);
  const [envoiEnCours, demarrerEnvoi] = useTransition();

  // Un minuteur par champ : on n'écrit pas à chaque frappe, mais on n'attend
  // pas non plus la fin de la partie.
  const minuteurs = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const signaler = useCallback(async (travail: Promise<unknown>) => {
    setEtatSauvegarde("en-cours");
    try {
      await travail;
      setEtatSauvegarde("repos");
    } catch {
      setEtatSauvegarde("erreur");
    }
  }, []);

  const choisir = (question: QuestionJouable, optionId: string) => {
    // La réponse est lue dans une variable avant d'être testée : TypeScript ne
    // sait pas affiner le type d'une expression indexée relue à chaque ligne.
    const courante = reponses[question.id];
    const actuelles = courante?.type === "choix" ? [...courante.optionIds] : [];

    const suivantes =
      question.type === "choix_unique"
        ? [optionId]
        : actuelles.includes(optionId)
          ? actuelles.filter((id) => id !== optionId)
          : [...actuelles, optionId];

    setReponses((r) => ({ ...r, [question.id]: { type: "choix", optionIds: suivantes } }));
    void signaler(sauvegarderChoix(passationId, question.id, suivantes));
  };

  const deplacer = (question: QuestionJouable, index: number, sens: -1 | 1) => {
    const enregistre = reponses[question.id];
    const courant =
      enregistre?.type === "ordre"
        ? [...enregistre.ordreIds]
        : question.elements.map((e) => e.id);

    const cible = index + sens;
    if (cible < 0 || cible >= courant.length) return;
    [courant[index], courant[cible]] = [courant[cible], courant[index]];

    setReponses((r) => ({ ...r, [question.id]: { type: "ordre", ordreIds: courant } }));
    void signaler(sauvegarderOrdre(passationId, question.id, courant));
  };

  const saisir = (question: QuestionJouable, champId: string, texte: string) => {
    setReponses((r) => {
      const courant = r[question.id];
      const valeurs =
        courant?.type === "champs" ? { ...courant.valeurs } : {};
      valeurs[champId] = texte;
      return { ...r, [question.id]: { type: "champs", valeurs } };
    });

    const cle = `${question.id}:${champId}`;
    clearTimeout(minuteurs.current.get(cle));
    minuteurs.current.set(
      cle,
      setTimeout(() => {
        void signaler(sauvegarderChamp(passationId, question.id, champId, texte));
      }, 700),
    );
  };

  const partie = diagnostic.parties[indexPartie];
  const derniere = indexPartie === diagnostic.parties.length - 1;

  const toutesQuestions = diagnostic.parties.flatMap((p) => p.questions);
  const repondues = toutesQuestions.filter((q) => {
    const r = reponses[q.id];
    if (!r) return false;
    if (r.type === "choix") return r.optionIds.length > 0;
    if (r.type === "ordre") return r.ordreIds.length > 0;
    return Object.values(r.valeurs).some((v) => v.trim() !== "");
  }).length;

  const sansReponse = toutesQuestions.filter(
    (q) => !q.estDefi && !reponses[q.id],
  ).length;

  const ordreAffiche = (question: QuestionJouable) => {
    const r = reponses[question.id];
    const ids =
      r?.type === "ordre" ? r.ordreIds : question.elements.map((e) => e.id);
    return ids
      .map((id) => question.elements.find((e) => e.id === id))
      .filter((e): e is { id: string; libelle: string } => Boolean(e));
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-[22px]">
      {/* ---------------------------------------------------------------- */}
      <header className="sticky top-0 z-10 -mx-[22px] border-b border-ligne bg-white/95 px-[22px] py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-extrabold text-encre">
            {diagnostic.titre}
          </span>
          <span className="text-xs text-texte">
            {elevePrenom} · {repondues} / {toutesQuestions.length} questions
            {etatSauvegarde === "en-cours" && " · enregistrement…"}
            {etatSauvegarde === "erreur" && (
              <span className="font-bold text-negatif"> · non enregistré</span>
            )}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ligne">
          <div
            className="h-full rounded-full bg-primaire transition-all"
            style={{
              width: `${Math.round((repondues / Math.max(1, toutesQuestions.length)) * 100)}%`,
            }}
          />
        </div>
      </header>

      <main className="flex-1 py-6">
        {confirmation ? (
          <section>
            <h1 className="mb-3 text-[clamp(1.5rem,3.5vw,2rem)] font-black">
              Tu as terminé&nbsp;?
            </h1>
            <p className="mb-4">
              Tu as répondu à <strong>{repondues}</strong> questions sur{" "}
              {toutesQuestions.length}.
              {sansReponse > 0 && (
                <>
                  {" "}
                  <strong className="text-negatif">
                    {sansReponse} question{sansReponse > 1 ? "s" : ""} sans
                    réponse
                  </strong>{" "}
                  — tu peux encore y revenir.
                </>
              )}
            </p>
            <p className="rounded-carte mb-6 border-2 border-soleil bg-soleil/10 p-4 text-sm">
              Une fois envoyé, <strong>tu ne pourras plus modifier tes
              réponses</strong>. Ton bilan sera calculé tout de suite.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={envoiEnCours}
                onClick={() => demarrerEnvoi(() => void terminer(passationId))}
                className="cursor-pointer rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
              >
                {envoiEnCours ? "Calcul du bilan…" : "Envoyer mes réponses"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmation(false)}
                className="cursor-pointer rounded-full border-2 border-ligne px-7 py-3.5 font-bold text-encre hover:bg-fond-doux"
              >
                Revenir aux questions
              </button>
            </div>
          </section>
        ) : (
          <section>
            <p className="mb-1 text-sm font-extrabold tracking-wide text-primaire uppercase">
              Partie {partie.ordre} sur {diagnostic.parties.length}
              {partie.dureeMin ? ` · environ ${partie.dureeMin} min` : ""}
            </p>
            <h1 className="mb-4 text-[clamp(1.5rem,3.5vw,2rem)] font-black">
              {partie.titre}
            </h1>

            {partie.consigne && (
              <p className="mb-4 text-sm text-texte">{partie.consigne}</p>
            )}

            {partie.texteSupport && (
              <div className="rounded-carte mb-6 border-l-4 border-primaire bg-fond-doux/70 px-5 py-4">
                {partie.titreSupport && (
                  <h2 className="mb-2 text-base font-extrabold">
                    {partie.titreSupport}
                  </h2>
                )}
                {partie.texteSupport.split(/\n{2,}/).map((p, i) => (
                  <p key={i} className="mb-2 last:mb-0">
                    {p}
                  </p>
                ))}
              </div>
            )}

            <ol className="flex flex-col gap-5">
              {partie.questions.map((q, i) => {
                const sectionNouvelle =
                  q.section && q.section !== partie.questions[i - 1]?.section;
                const reponse = reponses[q.id];

                return (
                  <li key={q.id}>
                    {sectionNouvelle && (
                      <h2 className="mt-4 mb-3 text-sm font-extrabold tracking-wide text-texte uppercase">
                        {q.section}
                      </h2>
                    )}
                    <div
                      className={`rounded-carte border-2 p-5 ${
                        q.estDefi
                          ? "border-soleil bg-soleil/5"
                          : "border-ligne bg-white/80"
                      }`}
                    >
                      <div className="mb-3 flex items-baseline gap-2">
                        <span className="text-lg font-black text-encre">
                          {q.numeroAffiche}
                        </span>
                        {q.estDefi && (
                          <span className="rounded-full bg-soleil/40 px-2.5 py-0.5 text-xs font-extrabold text-encre">
                            facultatif
                          </span>
                        )}
                      </div>

                      <div className="mb-4">
                        {q.enonce.split(/\n{2,}/).map((p, j) => (
                          <p key={j} className="mb-2 last:mb-0">
                            {p}
                          </p>
                        ))}
                      </div>

                      {/* --- choix unique et multiple --- */}
                      {(q.type === "choix_unique" || q.type === "choix_multiple") && (
                        <fieldset>
                          <legend className="sr-only">Réponses possibles</legend>
                          {q.type === "choix_multiple" && (
                            <p className="mb-2 text-xs font-bold text-texte">
                              Plusieurs réponses sont attendues.
                            </p>
                          )}
                          <div className="flex flex-col gap-2">
                            {q.options.map((o) => {
                              const coche =
                                reponse?.type === "choix" &&
                                reponse.optionIds.includes(o.id);
                              return (
                                <label
                                  key={o.id}
                                  className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-2.5 transition ${
                                    coche
                                      ? "border-primaire bg-primaire/5"
                                      : "border-ligne hover:bg-fond-doux"
                                  }`}
                                >
                                  <input
                                    type={q.type === "choix_unique" ? "radio" : "checkbox"}
                                    name={q.id}
                                    checked={Boolean(coche)}
                                    onChange={() => choisir(q, o.id)}
                                    className="mt-1.5 h-4 w-4 accent-[var(--color-primaire)]"
                                  />
                                  <span>
                                    <b>{o.lettre}.</b> {o.libelle}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                      )}

                      {/* --- rangement --- */}
                      {q.type === "ordre" && (
                        <ol className="flex flex-col gap-2">
                          {ordreAffiche(q).map((el, index, liste) => (
                            <li
                              key={el.id}
                              className="flex items-center gap-3 rounded-xl border-2 border-ligne bg-white px-4 py-2.5"
                            >
                              <span className="w-6 shrink-0 text-sm font-black text-primaire">
                                {index + 1}
                              </span>
                              <span className="flex-1 font-bold text-encre">
                                {el.libelle}
                              </span>
                              <button
                                type="button"
                                aria-label={`Monter ${el.libelle}`}
                                disabled={index === 0}
                                onClick={() => deplacer(q, index, -1)}
                                className="cursor-pointer rounded-lg border-2 border-ligne px-2.5 py-1 font-bold disabled:opacity-30"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                aria-label={`Descendre ${el.libelle}`}
                                disabled={index === liste.length - 1}
                                onClick={() => deplacer(q, index, 1)}
                                className="cursor-pointer rounded-lg border-2 border-ligne px-2.5 py-1 font-bold disabled:opacity-30"
                              >
                                ↓
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}

                      {/* --- saisies --- */}
                      {q.champs.length > 0 && (
                        <div className="flex flex-col gap-3">
                          {q.champs.map((c) => {
                            const valeur =
                              reponse?.type === "champs"
                                ? (reponse.valeurs[c.id] ?? "")
                                : "";
                            return (
                              <label key={c.id} className="block">
                                {c.libelle && (
                                  <span className="mb-1 block text-sm font-bold text-encre">
                                    {c.libelle}
                                  </span>
                                )}
                                {c.typeSaisie === "libre" ? (
                                  <textarea
                                    rows={3}
                                    value={valeur}
                                    onChange={(e) => saisir(q, c.id, e.target.value)}
                                    className={`${CHAMP} w-full`}
                                    placeholder="Tu peux écrire ton raisonnement ici (facultatif)"
                                  />
                                ) : (
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      inputMode={
                                        c.typeSaisie === "nombre" ? "decimal" : "text"
                                      }
                                      autoComplete="off"
                                      value={valeur}
                                      onChange={(e) => saisir(q, c.id, e.target.value)}
                                      className={`${CHAMP} w-full max-w-[22rem]`}
                                    />
                                    {c.unite && (
                                      <span className="text-sm font-bold text-texte">
                                        {c.unite}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            <nav className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={indexPartie === 0}
                onClick={() => {
                  setIndexPartie((i) => i - 1);
                  window.scrollTo({ top: 0 });
                }}
                className="cursor-pointer rounded-full border-2 border-ligne px-7 py-3.5 font-bold text-encre hover:bg-fond-doux disabled:opacity-30"
              >
                Partie précédente
              </button>
              <button
                type="button"
                onClick={() => {
                  if (derniere) setConfirmation(true);
                  else setIndexPartie((i) => i + 1);
                  window.scrollTo({ top: 0 });
                }}
                className="cursor-pointer rounded-full bg-primaire px-9 py-4 text-lg font-extrabold text-white transition hover:bg-primaire-fonce"
              >
                {derniere ? "J'ai terminé" : "Partie suivante"}
              </button>
            </nav>
          </section>
        )}
      </main>
    </div>
  );
}
