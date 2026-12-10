import { test } from "node:test";
import assert from "node:assert/strict";

import { calculerChantiers, type ChantierRef, type LienCompetence } from "./bilan.ts";
import type { NotationQuestion } from "./notation.ts";

/**
 * Les chantiers et leurs priorités (§7.3). Un petit diagnostic fictif, à
 * l'image du français 6ème : quatre chantiers, dont deux prioritaires
 * (grammaire et conjugaison), chacun évalué par plusieurs questions.
 */

const note = (
  questionId: string,
  points: number,
  pointsMax = 1,
  estDefi = false,
): NotationQuestion => ({
  questionId,
  estDefi,
  points,
  pointsMax,
  correcte: points === pointsMax,
  champs: [],
});

const CHANTIERS: ChantierRef[] = [
  { id: "lecture", ordre: 1, prioritaire: false },
  { id: "grammaire", ordre: 2, prioritaire: true },
  { id: "conjugaison", ordre: 3, prioritaire: true },
  { id: "vocabulaire", ordre: 4, prioritaire: false },
];

// compétence → chantier
const RATTACHEMENT = new Map([
  ["c-lecture", "lecture"],
  ["c-grammaire-1", "grammaire"],
  ["c-grammaire-2", "grammaire"],
  ["c-conjugaison", "conjugaison"],
  ["c-vocabulaire", "vocabulaire"],
]);

// quatre questions par chantier, la grammaire répartie sur deux compétences
const LIENS: LienCompetence[] = [
  ...["l1", "l2", "l3", "l4"].map((q) => ({ questionId: q, competenceId: "c-lecture", poids: 1 })),
  ...["g1", "g2"].map((q) => ({ questionId: q, competenceId: "c-grammaire-1", poids: 1 })),
  ...["g3", "g4"].map((q) => ({ questionId: q, competenceId: "c-grammaire-2", poids: 1 })),
  ...["j1", "j2", "j3", "j4"].map((q) => ({ questionId: q, competenceId: "c-conjugaison", poids: 1 })),
  ...["v1", "v2", "v3", "v4"].map((q) => ({ questionId: q, competenceId: "c-vocabulaire", poids: 1 })),
];

const TOUTES = LIENS.map((l) => l.questionId);

/** Toutes les questions justes, sauf celles qu'on nomme. */
const notations = (ratees: string[]) =>
  TOUTES.map((q) => note(q, ratees.includes(q) ? 0 : 1));

const statuts = (ratees: string[]) =>
  Object.fromEntries(
    calculerChantiers(notations(ratees), LIENS, RATTACHEMENT, CHANTIERS).map((r) => [
      r.chantierId,
      r.rang ? `${r.statut} ${r.rang}` : r.statut,
    ]),
  );

test("chantiers : tout juste, tout acquis", () => {
  assert.deepEqual(statuts([]), {
    lecture: "acquis",
    grammaire: "acquis",
    conjugaison: "acquis",
    vocabulaire: "acquis",
  });
});

test("chantiers : une seule question ratée n'est pas une priorité", () => {
  // 3 / 4 = 75 % : acquis au seuil. Il faut un chantier plus court pour
  // tomber sous le seuil avec une seule erreur.
  assert.equal(statuts(["l1"]).lecture, "acquis");

  const court = calculerChantiers(
    [note("x1", 0), note("x2", 1)],
    [
      { questionId: "x1", competenceId: "c-lecture", poids: 1 },
      { questionId: "x2", competenceId: "c-lecture", poids: 1 },
    ],
    RATTACHEMENT,
    CHANTIERS,
  );
  assert.equal(court.length, 1);
  assert.equal(court[0].statut, "a_surveiller"); // 50 %, mais une seule erreur
  assert.equal(court[0].rang, null);
});

test("chantiers : deux questions ratées sous le seuil font une priorité", () => {
  const r = statuts(["l1", "l2"]);
  assert.equal(r.lecture, "priorite 1");
});

test("chantiers : la grammaire et la conjugaison passent devant un chantier plus faible", () => {
  // Lecture à 0 %, grammaire et conjugaison à 50 % : les prioritaires d'abord.
  const r = statuts(["l1", "l2", "l3", "l4", "g1", "g3", "j1", "j2"]);
  assert.equal(r.grammaire, "priorite 1"); // à égalité de taux, l'ordre
  assert.equal(r.conjugaison, "priorite 2");
  assert.equal(r.lecture, "priorite 3");
});

test("chantiers : entre prioritaires, le plus faible d'abord", () => {
  const r = statuts(["g1", "g2", "j1", "j2", "j3"]);
  assert.equal(r.conjugaison, "priorite 1"); // 25 %
  assert.equal(r.grammaire, "priorite 2"); // 50 %
});

test("chantiers : trois priorités au plus, la quatrième passe à surveiller", () => {
  const r = statuts(["l1", "l2", "g1", "g2", "j1", "j2", "v1", "v2", "v3"]);
  assert.equal(r.grammaire, "priorite 1");
  assert.equal(r.conjugaison, "priorite 2");
  assert.equal(r.vocabulaire, "priorite 3"); // 25 %, plus faible que la lecture
  assert.equal(r.lecture, "a_surveiller");
});

test("chantiers : les questions ratées sont comptées et nommées", () => {
  const [lecture] = calculerChantiers(
    notations(["l2", "l4"]),
    LIENS,
    RATTACHEMENT,
    CHANTIERS,
  );
  assert.equal(lecture.chantierId, "lecture");
  assert.equal(lecture.questionsEvaluees, 4);
  assert.deepEqual(lecture.questionsRatees.sort(), ["l2", "l4"]);
  assert.equal(lecture.points, 2);
  assert.equal(lecture.pointsMax, 4);
});

test("chantiers : une question à moitié juste est ratée", () => {
  const r = calculerChantiers(
    [note("l1", 0.5, 1), note("l2", 0.5, 1), note("l3", 1), note("l4", 1)],
    LIENS.filter((l) => l.competenceId === "c-lecture"),
    RATTACHEMENT,
    CHANTIERS,
  );
  assert.equal(r[0].taux, 0.75);
  assert.equal(r[0].statut, "acquis");
  assert.equal(r[0].questionsRatees.length, 2);
});

test("chantiers : les défis et les rédactions non notées ne comptent pas", () => {
  const r = calculerChantiers(
    [note("l1", 1), note("l2", 1), note("defi", 0, 1, true), note("redaction", 0, 0)],
    [
      { questionId: "l1", competenceId: "c-lecture", poids: 1 },
      { questionId: "l2", competenceId: "c-lecture", poids: 1 },
      { questionId: "defi", competenceId: "c-lecture", poids: 1 },
      { questionId: "redaction", competenceId: "c-lecture", poids: 1 },
    ],
    RATTACHEMENT,
    CHANTIERS,
  );
  assert.equal(r[0].questionsEvaluees, 2);
  assert.equal(r[0].statut, "acquis");
});

test("chantiers : une compétence sans chantier est ignorée, un chantier sans question n'apparaît pas", () => {
  const r = calculerChantiers(
    [note("l1", 0), note("orpheline", 0)],
    [
      { questionId: "l1", competenceId: "c-lecture", poids: 1 },
      { questionId: "orpheline", competenceId: "c-inconnue", poids: 1 },
    ],
    RATTACHEMENT,
    CHANTIERS,
  );
  assert.deepEqual(
    r.map((x) => x.chantierId),
    ["lecture"],
  );
});

test("chantiers : rendus dans l'ordre du diagnostic", () => {
  const r = calculerChantiers(notations(["j1", "j2"]), LIENS, RATTACHEMENT, CHANTIERS);
  assert.deepEqual(
    r.map((x) => x.chantierId),
    ["lecture", "grammaire", "conjugaison", "vocabulaire"],
  );
});
