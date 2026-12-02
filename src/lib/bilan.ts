/**
 * Du score au bilan : niveaux de maîtrise et cinq grands objectifs
 * (specs §7.1, §7.3).
 *
 * Fonctions pures, pour la même raison que la notation : ce sont elles qui
 * décident de ce qu'une famille lira, et elles doivent pouvoir être vérifiées
 * sans base de données.
 *
 * Ces résultats sont **figés à la soumission** (§6.4). Une correction du
 * corrigé six mois plus tard ne doit pas réécrire un bilan déjà envoyé.
 */

import type { NotationQuestion } from "./notation.ts";

export type NiveauMaitrise = "non_maitrise" | "a_consolider" | "maitrise";

/** Seuil de maîtrise (§7.1). Au-dessus, la notion est considérée acquise. */
export const SEUIL_MAITRISE = 0.75;

/**
 * Beaucoup de compétences ne portent qu'une ou deux questions : « à
 * consolider » n'apparaît donc que là où la grille le permet. C'est voulu —
 * mieux vaut un niveau franc qu'une fausse précision.
 */
export function niveauMaitrise(points: number, pointsMax: number): NiveauMaitrise {
  if (pointsMax <= 0) return "non_maitrise";
  const taux = points / pointsMax;
  if (taux >= SEUIL_MAITRISE) return "maitrise";
  if (taux > 0) return "a_consolider";
  return "non_maitrise";
}

export type LienCompetence = {
  questionId: string;
  competenceId: string;
  poids: number;
};

export type ResultatCompetence = {
  competenceId: string;
  points: number;
  pointsMax: number;
  taux: number;
  niveau: NiveauMaitrise;
};

const arrondir = (n: number) => Math.round(n * 100) / 100;

/**
 * Agrège les points par compétence.
 *
 * Les questions Défi sont écartées : elles repèrent les élèves les plus à
 * l'aise et ne disent rien du socle (§5.5). Une compétence qui ne reçoit
 * aucun point possible — cas d'une question entièrement rédigée — n'est pas
 * restituée : un niveau de maîtrise calculé sur rien ne veut rien dire.
 */
export function calculerCompetences(
  notations: readonly NotationQuestion[],
  liens: readonly LienCompetence[],
): ResultatCompetence[] {
  const parQuestion = new Map(notations.map((n) => [n.questionId, n]));
  const cumul = new Map<string, { points: number; pointsMax: number }>();

  for (const lien of liens) {
    const notation = parQuestion.get(lien.questionId);
    if (!notation || notation.estDefi) continue;

    const courant = cumul.get(lien.competenceId) ?? { points: 0, pointsMax: 0 };
    courant.points += notation.points * lien.poids;
    courant.pointsMax += notation.pointsMax * lien.poids;
    cumul.set(lien.competenceId, courant);
  }

  return [...cumul.entries()]
    .filter(([, c]) => c.pointsMax > 0)
    .map(([competenceId, c]) => {
      const points = arrondir(c.points);
      const pointsMax = arrondir(c.pointsMax);
      return {
        competenceId,
        points,
        pointsMax,
        taux: points / pointsMax,
        niveau: niveauMaitrise(points, pointsMax),
      };
    });
}

export type CompetenceRef = {
  id: string;
  libelle: string;
  objectif: string;
  chapitre: string;
  ordre: number;
};

export type Objectif = {
  rang: number;
  competenceId: string;
  intitule: string;
  pourquoi: string | null;
};

/** Pour que « non maîtrisé » passe avant « à consolider » (§7.3, règle 2). */
const GRAVITE: Record<NiveauMaitrise, number> = {
  non_maitrise: 0,
  a_consolider: 1,
  maitrise: 2,
};

/**
 * Les cinq grands objectifs (§7.3), dérivés et jamais saisis à la main.
 *
 * `erreursParCompetence` porte, pour chaque compétence, les erreurs
 * révélatrices des questions effectivement ratées : c'est ce qui permet de
 * dire *pourquoi* un chapitre est à revoir, au lieu de répéter son intitulé.
 */
export function choisirObjectifs(
  resultats: readonly ResultatCompetence[],
  competences: readonly CompetenceRef[],
  erreursParCompetence: Readonly<Record<string, readonly string[]>> = {},
): Objectif[] {
  const parId = new Map(competences.map((c) => [c.id, c]));

  const candidats = resultats
    .filter((r) => r.niveau !== "maitrise")
    .map((r) => ({ resultat: r, competence: parId.get(r.competenceId) }))
    .filter((c): c is { resultat: ResultatCompetence; competence: CompetenceRef } =>
      Boolean(c.competence),
    )
    .sort((a, b) => {
      const gravite = GRAVITE[a.resultat.niveau] - GRAVITE[b.resultat.niveau];
      if (gravite !== 0) return gravite;
      if (a.resultat.taux !== b.resultat.taux)
        return a.resultat.taux - b.resultat.taux;
      // À égalité, l'ordre de la grille, qui suit la progression du programme :
      // on commence par ce qui vient en premier dans l'année.
      return a.competence.ordre - b.competence.ordre;
    });

  // Un même chapitre ne se donne pas deux fois à revoir : on garde la
  // compétence la plus faible, qui est la première rencontrée après le tri.
  const chapitresPris = new Set<string>();
  const objectifs: Objectif[] = [];

  for (const { competence } of candidats) {
    if (chapitresPris.has(competence.chapitre)) continue;
    chapitresPris.add(competence.chapitre);

    const erreurs = erreursParCompetence[competence.id] ?? [];
    objectifs.push({
      rang: objectifs.length + 1,
      competenceId: competence.id,
      intitule: competence.objectif,
      pourquoi: erreurs[0] ?? null,
    });

    if (objectifs.length === 5) break;
  }

  return objectifs;
}
