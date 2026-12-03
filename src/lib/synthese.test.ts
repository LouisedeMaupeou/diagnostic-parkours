import { test } from "node:test";
import assert from "node:assert/strict";

import {
  dureeLisible,
  redactionsNonNotees,
  scoresParPartie,
} from "./synthese.ts";
import type { PartieCorrigee, QuestionCorrigee } from "./correction.ts";

/** Une question corrigée minimale : seuls les champs utilisés ici varient. */
function question(
  numeroAffiche: string,
  points: number,
  pointsMax: number,
  options: Partial<QuestionCorrigee> = {},
): QuestionCorrigee {
  return {
    id: `q-${numeroAffiche}`,
    numeroAffiche,
    section: null,
    enonce: "",
    estDefi: false,
    points,
    pointsMax,
    correcte: points === pointsMax,
    aRepondu: true,
    options: [],
    ordreDonne: [],
    ordreAttendu: [],
    champs: [],
    explication: null,
    erreurRevelatrice: null,
    ...options,
  };
}

const partie = (
  ordre: number,
  titre: string,
  questions: QuestionCorrigee[],
): PartieCorrigee => ({ ordre, titre, questions });

test("score par partie : la somme des questions de la partie", () => {
  const scores = scoresParPartie([
    partie(1, "Calcul mental", [question("1", 2, 3), question("2", 1, 1)]),
    partie(2, "Géométrie", [question("3", 0, 4)]),
  ]);

  assert.equal(scores.length, 2);
  assert.deepEqual(
    scores.map((s) => [s.titre, s.points, s.pointsMax, s.pourcentage]),
    [
      ["Calcul mental", 3, 4, 75],
      ["Géométrie", 0, 4, 0],
    ],
  );
});

test("score par partie : les défis sont exclus, comme du score global", () => {
  // §5.5 : un défi est hors programme du niveau. Le mêler à sa partie
  // ferait apparaître un décrochage là où il n'y a qu'un dépassement non
  // atteint — et le professeur irait travailler le mauvais chapitre.
  const scores = scoresParPartie([
    partie(1, "Nombres", [
      question("1", 2, 2),
      question("Défi", 0, 5, { estDefi: true }),
    ]),
  ]);

  assert.deepEqual(
    [scores[0].points, scores[0].pointsMax, scores[0].pourcentage],
    [2, 2, 100],
  );
});

test("score par partie : une partie sans question notée n'a pas de pourcentage", () => {
  // Une partie entièrement composée de rédaction libre (§5.6) : afficher
  // « 0 % » serait un jugement, alors que rien n'a été noté.
  const scores = scoresParPartie([
    partie(1, "Rédaction", [question("1", 0, 0)]),
  ]);

  assert.equal(scores[0].pourcentage, null);
});

test("rédactions : on ne retourne que ce qui a été écrit", () => {
  const redactions = redactionsNonNotees([
    partie(1, "Problèmes", [
      question("5", 1, 2, {
        champs: [
          {
            libelle: "Résultat",
            typeSaisie: "nombre",
            unite: "€",
            saisie: "12",
            attendue: "12",
            correcte: true,
          },
          {
            libelle: "Explique ta démarche",
            typeSaisie: "libre",
            unite: null,
            saisie: "  j'ai fait 4 fois 3  ",
            attendue: "",
            correcte: null,
          },
        ],
      }),
      question("6", 0, 2, {
        champs: [
          {
            libelle: "Explique ta démarche",
            typeSaisie: "libre",
            unite: null,
            saisie: "   ",
            attendue: "",
            correcte: null,
          },
        ],
      }),
    ]),
  ]);

  assert.equal(redactions.length, 1);
  assert.deepEqual(redactions[0], {
    numeroAffiche: "5",
    section: null,
    partie: "Problèmes",
    consigne: "Explique ta démarche",
    texte: "j'ai fait 4 fois 3",
  });
});

test("durée : minutes, puis heures au-delà de soixante", () => {
  assert.equal(dureeLisible(0), "0 min");
  assert.equal(dureeLisible(90), "2 min"); // arrondi à la minute
  assert.equal(dureeLisible(32 * 60), "32 min");
  assert.equal(dureeLisible(59 * 60 + 20), "59 min");
  assert.equal(dureeLisible(65 * 60), "1 h 05");
  assert.equal(dureeLisible(125 * 60), "2 h 05");
});
