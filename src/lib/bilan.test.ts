import { test } from "node:test";
import assert from "node:assert/strict";

import {
  calculerCompetences,
  choisirObjectifs,
  niveauMaitrise,
  type CompetenceRef,
} from "./bilan.ts";
import type { NotationQuestion } from "./notation.ts";

test("niveaux de maîtrise : les seuils du §7.1", () => {
  assert.equal(niveauMaitrise(1, 1), "maitrise");
  assert.equal(niveauMaitrise(3, 4), "maitrise"); // exactement 75 %
  assert.equal(niveauMaitrise(2, 3), "a_consolider"); // 67 %
  assert.equal(niveauMaitrise(1, 2), "a_consolider");
  assert.equal(niveauMaitrise(0, 1), "non_maitrise");
  assert.equal(niveauMaitrise(0, 4), "non_maitrise");
});

test("niveaux : avec une seule question, le verdict est franc", () => {
  // La plupart des compétences du 6ème ne portent qu'une ou deux questions :
  // « à consolider » ne peut alors pas apparaître, et c'est voulu.
  assert.equal(niveauMaitrise(1, 1), "maitrise");
  assert.equal(niveauMaitrise(0, 1), "non_maitrise");
});

const notation = (
  questionId: string,
  points: number,
  pointsMax: number,
  estDefi = false,
): NotationQuestion => ({
  questionId,
  estDefi,
  points,
  pointsMax,
  correcte: points === pointsMax,
  champs: [],
});

test("compétences : agrégation de plusieurs questions", () => {
  const resultats = calculerCompetences(
    [notation("q1", 1, 1), notation("q2", 0, 1)],
    [
      { questionId: "q1", competenceId: "c1", poids: 1 },
      { questionId: "q2", competenceId: "c1", poids: 1 },
    ],
  );
  assert.equal(resultats.length, 1);
  assert.equal(resultats[0].points, 1);
  assert.equal(resultats[0].pointsMax, 2);
  assert.equal(resultats[0].niveau, "a_consolider");
});

test("compétences : les défis n'entrent pas dans les niveaux de maîtrise", () => {
  const resultats = calculerCompetences(
    [notation("q1", 0, 1), notation("defi", 1, 1, true)],
    [
      { questionId: "q1", competenceId: "c1", poids: 1 },
      // Un lien vers un défi ne devrait pas exister ; s'il en reste un, il ne
      // doit pas maquiller le résultat.
      { questionId: "defi", competenceId: "c1", poids: 1 },
    ],
  );
  assert.equal(resultats[0].pointsMax, 1);
  assert.equal(resultats[0].niveau, "non_maitrise");
});

test("compétences : une compétence sans point possible n'est pas restituée", () => {
  const resultats = calculerCompetences(
    [notation("q1", 0, 0)],
    [{ questionId: "q1", competenceId: "c1", poids: 1 }],
  );
  assert.deepEqual(resultats, []);
});

const competences: CompetenceRef[] = [
  { id: "c1", libelle: "Lire les grands nombres", objectif: "Revoir les grands nombres", chapitre: "Grands nombres", ordre: 1 },
  { id: "c2", libelle: "Valeur des chiffres", objectif: "Revoir la valeur des chiffres", chapitre: "Numération", ordre: 2 },
  { id: "c3", libelle: "Comparer des décimaux", objectif: "Revoir la comparaison des décimaux", chapitre: "Numération", ordre: 3 },
  { id: "c4", libelle: "Tables", objectif: "Reprendre les tables", chapitre: "Tables", ordre: 4 },
  { id: "c5", libelle: "Conversions", objectif: "Revoir les conversions", chapitre: "Conversions", ordre: 5 },
  { id: "c6", libelle: "Périmètre et aire", objectif: "Revoir périmètre et aire", chapitre: "Périmètre et aire", ordre: 6 },
  { id: "c7", libelle: "Symétrie", objectif: "Revoir la symétrie", chapitre: "Symétrie", ordre: 7 },
];

const resultat = (competenceId: string, points: number, pointsMax: number) => ({
  competenceId,
  points,
  pointsMax,
  taux: points / pointsMax,
  niveau: niveauMaitrise(points, pointsMax),
});

test("objectifs : le non maîtrisé passe avant le à consolider", () => {
  const objectifs = choisirObjectifs(
    [
      resultat("c1", 1, 2), // à consolider
      resultat("c4", 0, 1), // non maîtrisé
    ],
    competences,
  );
  assert.deepEqual(
    objectifs.map((o) => o.competenceId),
    ["c4", "c1"],
  );
  assert.deepEqual(
    objectifs.map((o) => o.rang),
    [1, 2],
  );
});

test("objectifs : un même chapitre n'est pas donné deux fois", () => {
  // c2 et c3 partagent le chapitre « Numération ».
  const objectifs = choisirObjectifs(
    [resultat("c2", 0, 1), resultat("c3", 0, 2), resultat("c4", 0, 1)],
    competences,
  );
  const chapitres = objectifs.map(
    (o) => competences.find((c) => c.id === o.competenceId)!.chapitre,
  );
  assert.equal(new Set(chapitres).size, chapitres.length);
  assert.equal(objectifs.length, 2);
});

test("objectifs : jamais plus de cinq", () => {
  const objectifs = choisirObjectifs(
    competences.map((c) => resultat(c.id, 0, 1)),
    competences,
  );
  assert.equal(objectifs.length, 5);
  // Les cinq premiers chapitres de la progression, puisque tout est à zéro.
  assert.deepEqual(
    objectifs.map((o) => o.competenceId),
    ["c1", "c2", "c4", "c5", "c6"],
  );
});

test("objectifs : les compétences maîtrisées n'y figurent pas", () => {
  const objectifs = choisirObjectifs(
    [resultat("c1", 1, 1), resultat("c2", 2, 2)],
    competences,
  );
  assert.deepEqual(objectifs, []);
});

test("objectifs : le pourquoi vient de l'erreur réellement commise", () => {
  const objectifs = choisirObjectifs([resultat("c3", 0, 1)], competences, {
    c3: ["3,5 placé en premier : « plus il y a de chiffres, plus le nombre est grand »"],
  });
  assert.equal(objectifs[0].intitule, "Revoir la comparaison des décimaux");
  assert.match(objectifs[0].pourquoi ?? "", /plus il y a de chiffres/);
});

test("objectifs : sans erreur révélatrice, le pourquoi reste vide plutôt qu'inventé", () => {
  const objectifs = choisirObjectifs([resultat("c3", 0, 1)], competences);
  assert.equal(objectifs[0].pourquoi, null);
});

test("objectifs : à gravité égale, le plus faible taux passe devant", () => {
  // Les deux sont « à consolider » ; c'est le taux qui départage, et non
  // l'ordre de la grille.
  const objectifs = choisirObjectifs(
    [resultat("c1", 2, 4), resultat("c4", 1, 4)],
    competences,
  );
  assert.deepEqual(
    objectifs.map((o) => o.competenceId),
    ["c4", "c1"],
  );
});
