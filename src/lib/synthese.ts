import type { PartieCorrigee } from "@/lib/correction.ts";

/**
 * Synthèse d'une passation pour la fiche élève (specs §10).
 *
 * Le professeur ne cherche pas la même chose que la famille. La famille veut
 * la correction, question par question : c'est ce que montre `bilan.tsx`. Le
 * professeur veut savoir **par où commencer** — quelle partie du sujet a
 * décroché, quelles compétences sont à reprendre, et ce que l'élève a écrit
 * de sa main quand on ne lui demandait pas une case à cocher.
 *
 * Ces fonctions sont **pures** : elles ne lisent que le bilan déjà chargé par
 * `correction.ts`, qui reste l'unique source de données. Elles sont ici, et
 * non dans le composant, pour être testées — un score par partie faux
 * enverrait un professeur travailler le mauvais chapitre.
 */

export type ScorePartie = {
  ordre: number;
  titre: string;
  points: number;
  pointsMax: number;
  /** `null` quand la partie ne compte aucune question notée. */
  pourcentage: number | null;
};

/**
 * Le score de chaque partie du sujet.
 *
 * Les questions Défi sont **exclues**, comme elles le sont du score global
 * (§5.5) : elles sont au-delà du programme du niveau, et les mêler aux
 * parties ferait apparaître un décrochage là où il n'y a qu'un dépassement
 * non atteint. Elles se lisent à part, dans le score défi.
 */
export function scoresParPartie(parties: PartieCorrigee[]): ScorePartie[] {
  return parties.map((partie) => {
    const notees = partie.questions.filter((q) => !q.estDefi);
    const points = notees.reduce((somme, q) => somme + q.points, 0);
    const pointsMax = notees.reduce((somme, q) => somme + q.pointsMax, 0);

    return {
      ordre: partie.ordre,
      titre: partie.titre,
      points,
      pointsMax,
      pourcentage: pointsMax > 0 ? Math.round((points / pointsMax) * 100) : null,
    };
  });
}

export type Redaction = {
  numeroAffiche: string;
  section: string | null;
  partie: string;
  consigne: string | null;
  texte: string;
};

/**
 * Ce que l'élève a rédigé dans les zones libres, non notées (§5.6).
 *
 * C'est la partie du diagnostic qu'aucune note ne résume : la démarche d'un
 * problème, une phrase de justification. Les zones restées vides ne sont pas
 * retournées — il n'y a rien à lire, et les faire figurer donnerait à une
 * page blanche l'air d'un corpus.
 */
export function redactionsNonNotees(parties: PartieCorrigee[]): Redaction[] {
  const redactions: Redaction[] = [];

  for (const partie of parties) {
    for (const question of partie.questions) {
      for (const champ of question.champs) {
        if (champ.typeSaisie !== "libre") continue;
        if (champ.saisie.trim() === "") continue;

        redactions.push({
          numeroAffiche: question.numeroAffiche,
          section: question.section,
          partie: partie.titre,
          consigne: champ.libelle,
          texte: champ.saisie.trim(),
        });
      }
    }
  }

  return redactions;
}

/**
 * Une durée en minutes lisible. Au-delà de l'heure, « 1 h 05 » plutôt que
 * « 65 min » : un diagnostic de plus d'une heure est un signal en soi, et il
 * doit se voir.
 */
export function dureeLisible(secondes: number): string {
  const minutes = Math.max(0, Math.round(secondes / 60));
  if (minutes < 60) return `${minutes} min`;

  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  return `${heures} h ${String(reste).padStart(2, "0")}`;
}
