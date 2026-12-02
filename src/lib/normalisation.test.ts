import { test } from "node:test";
import assert from "node:assert/strict";

import { estCorrecte, normaliser, plier } from "./normalisation.ts";

test("plier : casse, accents et espaces de toutes sortes", () => {
  assert.equal(plier("Forêt"), "foret");
  assert.equal(plier("  ILS   PRENAIENT "), "ilsprenaient");
  // Espace insécable et espace fine insécable : ce que produit un traitement
  // de texte, et ce qu'un élève peut coller depuis le sujet.
  assert.equal(plier("3 040 605"), "3040605");
});

test("nombre : les séparateurs de milliers et les décimales équivalentes", () => {
  assert.equal(normaliser("3 500", "nombre"), "3500");
  assert.equal(normaliser("3500", "nombre"), "3500");
  assert.equal(normaliser("3500,0", "nombre"), "3500");
  assert.equal(normaliser("3500.00", "nombre"), "3500");
  assert.equal(normaliser("2,5", "nombre"), "2.5");
  assert.equal(normaliser("2.5", "nombre"), "2.5");
});

test("nombre : ce qui n'est pas un nombre n'en devient pas un", () => {
  assert.equal(normaliser("beaucoup", "nombre"), null);
  assert.equal(normaliser("", "nombre"), null);
  assert.equal(normaliser("3,5,2", "nombre"), null);
  assert.equal(normaliser("16h35", "nombre"), null);
});

test("nombre : 3,05 et 3,5 restent deux réponses différentes", () => {
  // La tolérance ne doit jamais effacer l'erreur que la question cherche :
  // c'est exactement la confusion que mesure la question 3 du sujet de maths.
  assert.notEqual(normaliser("3,05", "nombre"), normaliser("3,5", "nombre"));
  assert.equal(estCorrecte("3,5", ["3,05"], "nombre"), false);
});

test("texte : la ponctuation finale recopiée du sujet ne compte pas faux", () => {
  assert.equal(
    estCorrecte(
      "Nous terminerons notre travail avant midi.",
      ["nous terminerons notre travail avant midi"],
      "texte",
    ),
    true,
  );
});

test("texte : accents et majuscules sont tolérés", () => {
  assert.equal(estCorrecte("ECRITES", ["écrites"], "texte"), true);
  assert.equal(estCorrecte("ecrites", ["écrites"], "texte"), true);
  assert.equal(estCorrecte("écrites", ["écrites"], "texte"), true);
});

test("texte : une autre réponse reste fausse", () => {
  assert.equal(estCorrecte("écrit", ["écrites"], "texte"), false);
  assert.equal(estCorrecte("marchèrent", ["marchaient"], "texte"), false);
});

test("texte : plusieurs formulations acceptées", () => {
  for (const saisie of ["ils prenaient", "prenaient", "Ils prenaient"]) {
    assert.equal(
      estCorrecte(saisie, ["ils prenaient", "prenaient", "elles prenaient"], "texte"),
      true,
      `« ${saisie} » devrait être acceptée`,
    );
  }
});

test("texte : le signe de comparaison est comparé tel quel", () => {
  assert.equal(estCorrecte("<", ["<"], "texte"), true);
  assert.equal(estCorrecte(">", ["<"], "texte"), false);
});

test("fraction : les trois signes de division de l'école", () => {
  assert.equal(normaliser("3/8", "fraction"), "3/8");
  assert.equal(normaliser("3 / 8", "fraction"), "3/8");
  assert.equal(normaliser("3:8", "fraction"), "3/8");
  assert.equal(normaliser("3÷8", "fraction"), "3/8");
});

test("fraction : une fraction n'est pas un décimal", () => {
  // 0,375 vaut bien 3/8, mais la question demande une fraction : accepter le
  // décimal masquerait que l'élève n'a pas su l'écrire.
  assert.equal(normaliser("0,375", "fraction"), null);
  assert.equal(estCorrecte("0,375", ["3/8"], "fraction"), false);
  assert.equal(estCorrecte("3/5", ["3/8"], "fraction"), false);
});

test("nombre : l'unité réécrite par l'élève est tolérée", () => {
  assert.equal(estCorrecte("13,50 €", ["13,50"], "nombre", "€"), true);
  assert.equal(estCorrecte("3500 m", ["3500"], "nombre", "m"), true);
  assert.equal(estCorrecte("40 cm²", ["40"], "nombre", "cm²"), true);
  assert.equal(estCorrecte("40 cm2", ["40"], "nombre", "cm²"), true);
  assert.equal(estCorrecte("135 minutes", ["135"], "nombre", "minutes"), true);
});

test("nombre : retirer l'unité ne doit pas casser un horaire", () => {
  // « 16h35 » est une réponse de type texte ; si on la traitait en nombre,
  // retirer le « h » donnerait un résultat absurde. Le type protège.
  assert.equal(estCorrecte("16h35", ["16h35"], "texte"), true);
  assert.equal(estCorrecte("16 h 35", ["16h35"], "texte"), true);
  assert.equal(estCorrecte("16h35", ["16h35"], "nombre"), false);
});

test("une réponse vide est fausse, et une rédaction n'est jamais notée", () => {
  assert.equal(estCorrecte("", ["5"], "nombre"), false);
  assert.equal(estCorrecte("   ", ["5"], "nombre"), false);
  assert.equal(estCorrecte(null, ["5"], "nombre"), false);
  assert.equal(estCorrecte(undefined, ["5"], "nombre"), false);
  assert.equal(estCorrecte("une longue explication", [], "libre"), false);
});

test("cas réels tirés des deux sujets du 6ème", () => {
  const cas: Array<[string, string[], "nombre" | "texte" | "fraction", boolean]> = [
    ["3 040 605", ["3040605"], "nombre", true],
    ["3040605", ["3040605"], "nombre", true],
    ["340 605", ["3040605"], "nombre", false],
    ["0,25", ["0,25"], "nombre", true],
    [".25", ["0,25"], "nombre", false],
    ["3,04", ["3,04"], "nombre", true],
    ["3,4", ["3,04"], "nombre", false],
    ["2 376", ["2376"], "nombre", true],
    ["adjectif", ["adjectif qualificatif", "adjectif"], "texte", true],
    ["Adjectif qualificatif", ["adjectif qualificatif", "adjectif"], "texte", true],
    ["nom", ["adjectif qualificatif", "adjectif"], "texte", false],
    ["les élèves", ["les élèves", "élèves"], "texte", true],
    ["Les eleves", ["les élèves", "élèves"], "texte", true],
    ["de magnifiques fleurs rouges", ["de magnifiques fleurs rouges", "des magnifiques fleurs rouges"], "texte", true],
    ["des magnifiques fleurs rouges", ["de magnifiques fleurs rouges", "des magnifiques fleurs rouges"], "texte", true],
  ];

  for (const [saisie, acceptees, type, attendu] of cas) {
    assert.equal(
      estCorrecte(saisie, acceptees, type),
      attendu,
      `« ${saisie} » face à [${acceptees.join(", ")}]`,
    );
  }
});
