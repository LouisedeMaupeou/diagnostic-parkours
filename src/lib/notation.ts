/**
 * Notation d'une passation (specs §5, §6.4).
 *
 * Fonctions pures : elles ne connaissent ni la base, ni le réseau, ni React.
 * C'est volontaire — la notation est le seul endroit où une erreur produit un
 * bilan faux sans que personne ne s'en aperçoive, donc elle doit être testable
 * sans rien monter.
 *
 * Toute la notation se fait **côté serveur** : le navigateur de l'élève ne
 * reçoit jamais `est_correcte` ni `reponses_acceptees` (§4.2).
 */

import { estCorrecte, type TypeSaisie } from "./normalisation.ts";

export type ChampNotable = {
  id: string;
  typeSaisie: TypeSaisie;
  reponsesAcceptees: readonly string[];
  points: number;
  unite?: string | null;
};

export type QuestionNotable = {
  id: string;
  type: "choix_unique" | "choix_multiple" | "ordre" | "saisie_courte" | "texte_libre";
  points: number;
  estDefi: boolean;
  options?: readonly { id: string; estCorrecte: boolean }[];
  elements?: readonly { id: string; positionAttendue: number }[];
  champs?: readonly ChampNotable[];
};

/** Ce que l'élève a saisi pour une question. */
export type ReponseSaisie =
  | { type: "choix"; optionIds: readonly string[] }
  | { type: "ordre"; ordreIds: readonly string[] }
  | { type: "champs"; valeurs: Readonly<Record<string, string>> };

export type NotationChamp = {
  champId: string;
  /** `null` pour une zone de rédaction : elle n'est pas notée (§5.6). */
  correcte: boolean | null;
  points: number;
};

export type NotationQuestion = {
  questionId: string;
  estDefi: boolean;
  points: number;
  pointsMax: number;
  /** `null` quand la question ne comporte que de la rédaction. */
  correcte: boolean | null;
  champs: NotationChamp[];
};

/** Arrondi à deux décimales : les points sont stockés en numeric(5,2). */
const arrondir = (n: number) => Math.round(n * 100) / 100;

/**
 * Note une question. Une question sans réponse vaut 0 — l'absence de réponse
 * est une information, pas un cas particulier à écarter.
 */
export function noterQuestion(
  question: QuestionNotable,
  reponse: ReponseSaisie | null | undefined,
): NotationQuestion {
  const base = {
    questionId: question.id,
    estDefi: question.estDefi,
    champs: [] as NotationChamp[],
  };

  if (question.type === "choix_unique" || question.type === "choix_multiple") {
    const options = question.options ?? [];
    const pointsMax = question.points;
    const choisies = new Set(
      reponse?.type === "choix" ? reponse.optionIds : [],
    );
    const bonnes = options.filter((o) => o.estCorrecte);
    const bonnesCochees = bonnes.filter((o) => choisies.has(o.id)).length;
    const mauvaisesCochees = options.filter(
      (o) => !o.estCorrecte && choisies.has(o.id),
    ).length;

    if (question.type === "choix_unique") {
      const juste = bonnesCochees === 1 && mauvaisesCochees === 0;
      return { ...base, points: juste ? pointsMax : 0, pointsMax, correcte: juste };
    }

    // Choix multiple : notation proportionnelle, bornée à 0 (§5.2). Cocher
    // toutes les cases ne doit rien rapporter.
    const part = bonnes.length === 0
      ? 0
      : Math.max(0, (bonnesCochees - mauvaisesCochees) / bonnes.length);
    return {
      ...base,
      points: arrondir(pointsMax * part),
      pointsMax,
      correcte: part === 1,
    };
  }

  if (question.type === "ordre") {
    const elements = question.elements ?? [];
    const pointsMax = question.points;
    const attendu = [...elements]
      .sort((a, b) => a.positionAttendue - b.positionAttendue)
      .map((e) => e.id);
    const donne = reponse?.type === "ordre" ? [...reponse.ordreIds] : [];
    // Tout juste ou rien (§5.4) : un rangement partiellement correct ne prouve
    // pas que l'élève sait comparer des décimaux.
    const juste =
      donne.length === attendu.length &&
      donne.every((id, i) => id === attendu[i]);
    return { ...base, points: juste ? pointsMax : 0, pointsMax, correcte: juste };
  }

  // saisie_courte et texte_libre : chaque champ est noté séparément.
  const champs = question.champs ?? [];
  const valeurs = reponse?.type === "champs" ? reponse.valeurs : {};

  const notations: NotationChamp[] = champs.map((c) => {
    if (c.typeSaisie === "libre") {
      return { champId: c.id, correcte: null, points: 0 };
    }
    const juste = estCorrecte(valeurs[c.id], c.reponsesAcceptees, c.typeSaisie, c.unite);
    return { champId: c.id, correcte: juste, points: juste ? c.points : 0 };
  });

  const notes = notations.filter((n) => n.correcte !== null);
  const pointsMax = arrondir(
    champs
      .filter((c) => c.typeSaisie !== "libre")
      .reduce((s, c) => s + c.points, 0),
  );

  return {
    ...base,
    champs: notations,
    points: arrondir(notations.reduce((s, n) => s + n.points, 0)),
    pointsMax,
    correcte: notes.length === 0 ? null : notes.every((n) => n.correcte === true),
  };
}

export type TotalPassation = {
  score: number;
  scoreMax: number;
  scoreDefi: number;
  scoreDefiMax: number;
  /** Nombre de défis entièrement réussis, pour la ligne « défis : 4 / 6 ». */
  defisReussis: number;
  defisTotal: number;
};

/**
 * Totaux d'une passation. Les défis sont comptés à part et n'entrent jamais
 * dans le score principal ni dans les niveaux de maîtrise (§5.5).
 */
export function totaliser(notations: readonly NotationQuestion[]): TotalPassation {
  const principales = notations.filter((n) => !n.estDefi);
  const defis = notations.filter((n) => n.estDefi);

  return {
    score: arrondir(principales.reduce((s, n) => s + n.points, 0)),
    scoreMax: arrondir(principales.reduce((s, n) => s + n.pointsMax, 0)),
    scoreDefi: arrondir(defis.reduce((s, n) => s + n.points, 0)),
    scoreDefiMax: arrondir(defis.reduce((s, n) => s + n.pointsMax, 0)),
    defisReussis: defis.filter((n) => n.correcte === true).length,
    defisTotal: defis.length,
  };
}
