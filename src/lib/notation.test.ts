import { test } from "node:test";
import assert from "node:assert/strict";

import {
  noterQuestion,
  totaliser,
  type QuestionNotable,
} from "./notation.ts";

const choixUnique: QuestionNotable = {
  id: "q1",
  type: "choix_unique",
  points: 1,
  estDefi: false,
  options: [
    { id: "a", estCorrecte: false },
    { id: "b", estCorrecte: true },
    { id: "c", estCorrecte: false },
    { id: "d", estCorrecte: false },
  ],
};

test("choix unique : juste, faux, sans réponse", () => {
  assert.equal(noterQuestion(choixUnique, { type: "choix", optionIds: ["b"] }).points, 1);
  assert.equal(noterQuestion(choixUnique, { type: "choix", optionIds: ["a"] }).points, 0);
  assert.equal(noterQuestion(choixUnique, null).points, 0);
  assert.equal(noterQuestion(choixUnique, null).correcte, false);
});

test("choix unique : pas de point négatif", () => {
  // Un diagnostic mesure, il ne sanctionne pas le hasard (§5.1).
  assert.ok(noterQuestion(choixUnique, { type: "choix", optionIds: ["a"] }).points >= 0);
});

// Les sept conjonctions de coordination parmi dix mots (français, P2 Q7).
const choixMultiple: QuestionNotable = {
  id: "q7",
  type: "choix_multiple",
  points: 2,
  estDefi: false,
  options: [
    { id: "mais", estCorrecte: true },
    { id: "parce-que", estCorrecte: false },
    { id: "ou", estCorrecte: true },
    { id: "et", estCorrecte: true },
    { id: "lorsque", estCorrecte: false },
    { id: "donc", estCorrecte: true },
    { id: "or", estCorrecte: true },
    { id: "ni", estCorrecte: true },
    { id: "puis", estCorrecte: false },
    { id: "car", estCorrecte: true },
  ],
};

const SEPT = ["mais", "ou", "et", "donc", "or", "ni", "car"];

test("choix multiple : notation proportionnelle", () => {
  const tout = noterQuestion(choixMultiple, { type: "choix", optionIds: SEPT });
  assert.equal(tout.points, 2);
  assert.equal(tout.correcte, true);

  // Six bonnes sur sept : 6/7 des points.
  const presque = noterQuestion(choixMultiple, {
    type: "choix",
    optionIds: SEPT.slice(0, 6),
  });
  assert.equal(presque.points, 1.71);
  assert.equal(presque.correcte, false);

  // Une mauvaise cochée en plus retire l'équivalent d'une bonne.
  const avecFaux = noterQuestion(choixMultiple, {
    type: "choix",
    optionIds: [...SEPT, "puis"],
  });
  assert.equal(avecFaux.points, 1.71);
});

test("choix multiple : tout cocher ne rapporte rien", () => {
  const tout = noterQuestion(choixMultiple, {
    type: "choix",
    optionIds: choixMultiple.options!.map((o) => o.id),
  });
  // 7 bonnes − 3 mauvaises = 4, sur 7 → la stratégie reste perdante.
  assert.ok(tout.points < 2);
  assert.equal(tout.correcte, false);
});

test("choix multiple : la note ne descend jamais sous zéro", () => {
  const quePourri = noterQuestion(choixMultiple, {
    type: "choix",
    optionIds: ["parce-que", "lorsque", "puis"],
  });
  assert.equal(quePourri.points, 0);
});

// Ranger 3,5 / 3,15 / 3,05 / 3,51 (maths, P1 Q3).
const rangement: QuestionNotable = {
  id: "q3",
  type: "ordre",
  points: 1,
  estDefi: false,
  elements: [
    { id: "e35", positionAttendue: 3 },
    { id: "e315", positionAttendue: 2 },
    { id: "e305", positionAttendue: 1 },
    { id: "e351", positionAttendue: 4 },
  ],
};

test("rangement : tout juste ou rien", () => {
  const juste = noterQuestion(rangement, {
    type: "ordre",
    ordreIds: ["e305", "e315", "e35", "e351"],
  });
  assert.equal(juste.points, 1);

  // Deux éléments intervertis : rien. Un rangement presque bon ne prouve pas
  // qu'on sait comparer des décimaux (§5.4).
  const presque = noterQuestion(rangement, {
    type: "ordre",
    ordreIds: ["e305", "e35", "e315", "e351"],
  });
  assert.equal(presque.points, 0);

  assert.equal(noterQuestion(rangement, null).points, 0);
});

// Les quatre conversions (maths, P5 Q1).
const conversions: QuestionNotable = {
  id: "q5",
  type: "saisie_courte",
  points: 4,
  estDefi: false,
  champs: [
    { id: "km", typeSaisie: "nombre", reponsesAcceptees: ["3500"], points: 1 },
    { id: "cm", typeSaisie: "nombre", reponsesAcceptees: ["2,5"], points: 1 },
    { id: "kg", typeSaisie: "nombre", reponsesAcceptees: ["2000"], points: 1 },
    { id: "l", typeSaisie: "nombre", reponsesAcceptees: ["150"], points: 1 },
  ],
};

test("saisie : chaque champ est noté séparément", () => {
  const partielle = noterQuestion(conversions, {
    type: "champs",
    valeurs: { km: "3 500", cm: "250", kg: "2000", l: "" },
  });
  assert.equal(partielle.points, 2);
  assert.equal(partielle.pointsMax, 4);
  assert.equal(partielle.correcte, false);
  assert.deepEqual(
    partielle.champs.map((c) => c.correcte),
    [true, false, true, false],
  );
});

test("saisie : une question n'est correcte que si tous ses champs le sont", () => {
  const tout = noterQuestion(conversions, {
    type: "champs",
    valeurs: { km: "3500", cm: "2,5", kg: "2 000", l: "150" },
  });
  assert.equal(tout.points, 4);
  assert.equal(tout.correcte, true);
});

// Un problème : un champ noté, une rédaction qui ne l'est pas (§5.6).
const probleme: QuestionNotable = {
  id: "p4q1",
  type: "saisie_courte",
  points: 1,
  estDefi: false,
  champs: [
    { id: "res", typeSaisie: "nombre", reponsesAcceptees: ["113"], points: 1, unite: "livres" },
    { id: "redac", typeSaisie: "libre", reponsesAcceptees: [], points: 0 },
  ],
};

test("la zone de rédaction ne pèse ni sur les points ni sur le maximum", () => {
  const avecRedaction = noterQuestion(probleme, {
    type: "champs",
    valeurs: { res: "113 livres", redac: "12 × 24 = 288 puis 288 − 175 = 113" },
  });
  assert.equal(avecRedaction.points, 1);
  assert.equal(avecRedaction.pointsMax, 1);
  assert.equal(avecRedaction.correcte, true);
  assert.equal(avecRedaction.champs.find((c) => c.champId === "redac")?.correcte, null);

  // Une belle rédaction ne rattrape pas un résultat faux.
  const fausse = noterQuestion(probleme, {
    type: "champs",
    valeurs: { res: "288", redac: "12 × 24 = 288" },
  });
  assert.equal(fausse.points, 0);
});

test("totaux : les défis sont comptés à part", () => {
  const notations = [
    noterQuestion(choixUnique, { type: "choix", optionIds: ["b"] }),
    noterQuestion(conversions, {
      type: "champs",
      valeurs: { km: "3500", cm: "2,5", kg: "", l: "" },
    }),
    noterQuestion(
      { ...rangement, id: "defi1", estDefi: true },
      { type: "ordre", ordreIds: ["e305", "e315", "e35", "e351"] },
    ),
    noterQuestion({ ...choixUnique, id: "defi2", estDefi: true }, null),
  ];

  const t = totaliser(notations);
  assert.equal(t.score, 3); // 1 + 2
  assert.equal(t.scoreMax, 5); // 1 + 4
  assert.equal(t.scoreDefi, 1);
  assert.equal(t.scoreDefiMax, 2);
  assert.equal(t.defisReussis, 1);
  assert.equal(t.defisTotal, 2);
});
