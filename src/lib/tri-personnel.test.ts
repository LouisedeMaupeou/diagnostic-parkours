import { test } from "node:test";
import assert from "node:assert/strict";

import { trierDestinataires, type EtatConnu } from "./tri-personnel.ts";

/**
 * Le tri décide qui reçoit un accès en lecture aux réponses de tous les
 * enfants : ses refus sont la seule barrière entre un fichier mal rempli et
 * un accès de trop.
 */

const MAINTENANT = Date.parse("2026-12-07T12:00:00Z");
const DANS_DIX_JOURS = "2026-12-17T12:00:00.000Z";
const IL_Y_A_DEUX_JOURS = "2026-12-05T12:00:00.000Z";

const rien = (): EtatConnu => ({ comptes: new Map(), invitations: new Map() });

test("une adresse mal formée est rejetée, et n'empêche pas les autres", () => {
  const { valides, rejetees } = trierDestinataires(
    [{ email: "marie.durand" }, { email: "paul@exemple.fr" }],
    rien(),
    MAINTENANT,
  );

  assert.equal(rejetees.length, 1);
  assert.equal(rejetees[0].ligne, 1);
  assert.equal(rejetees[0].motif, "adresse invalide");
  assert.deepEqual(
    valides.map((v) => v.email),
    ["paul@exemple.fr"],
  );
});

test("l'adresse est normalisée : casse et espaces", () => {
  const { valides } = trierDestinataires(
    [{ email: "  Marie.DURAND@Exemple.FR " }],
    rien(),
    MAINTENANT,
  );

  assert.equal(valides[0].email, "marie.durand@exemple.fr");
});

test("le même professeur deux fois dans le fichier n'est invité qu'une fois", () => {
  const { valides, rejetees } = trierDestinataires(
    [{ email: "marie@exemple.fr" }, { email: "MARIE@exemple.fr" }],
    rien(),
    MAINTENANT,
  );

  assert.equal(valides.length, 1);
  assert.equal(rejetees.length, 1);
  assert.equal(rejetees[0].motif, "doublon dans le fichier");
});

test("un compte professeur ou admin déjà actif n'est pas réinvité", () => {
  const connu = rien();
  connu.comptes.set("prof@exemple.fr", { role: "professeur", desactive: false });
  connu.comptes.set("chef@exemple.fr", { role: "admin", desactive: false });

  const { valides, rejetees } = trierDestinataires(
    [{ email: "prof@exemple.fr" }, { email: "chef@exemple.fr" }],
    connu,
    MAINTENANT,
  );

  assert.equal(valides.length, 0);
  assert.deepEqual(
    rejetees.map((r) => r.motif),
    ["compte professeur déjà actif", "compte admin déjà actif"],
  );
});

test("un compte désactivé ne se rouvre pas par une invitation", () => {
  const connu = rien();
  connu.comptes.set("ancien@exemple.fr", { role: "professeur", desactive: true });

  const { valides, rejetees } = trierDestinataires(
    [{ email: "ancien@exemple.fr" }],
    connu,
    MAINTENANT,
  );

  assert.equal(valides.length, 0);
  assert.match(rejetees[0].motif, /désactivé/);
});

test("un compte famille devient professeur, et l'écran l'annonce", () => {
  const connu = rien();
  connu.comptes.set("parent@exemple.fr", { role: "famille", desactive: false });

  const { valides } = trierDestinataires(
    [{ email: "parent@exemple.fr" }],
    connu,
    MAINTENANT,
  );

  assert.equal(valides.length, 1);
  assert.equal(valides[0].comptePrealable, true);
  assert.equal(valides[0].prolongation, null);
});

test("une invitation encore valable n'est pas doublée", () => {
  const connu = rien();
  connu.invitations.set("marie@exemple.fr", {
    id: "inv-1",
    expireLe: DANS_DIX_JOURS,
  });

  const { valides, rejetees } = trierDestinataires(
    [{ email: "marie@exemple.fr" }],
    connu,
    MAINTENANT,
  );

  assert.equal(valides.length, 0);
  assert.match(rejetees[0].motif, /lien encore valable/);
});

test("une invitation expirée est prolongée sur la même ligne", () => {
  const connu = rien();
  connu.invitations.set("marie@exemple.fr", {
    id: "inv-1",
    expireLe: IL_Y_A_DEUX_JOURS,
  });

  const { valides } = trierDestinataires(
    [{ email: "marie@exemple.fr", prenom: "Marie" }],
    connu,
    MAINTENANT,
  );

  // Le lien est dérivé de l'identifiant : prolonger la même ligne rend le même
  // lien, et celui que le professeur a déjà reçu continue de marcher.
  assert.equal(valides.length, 1);
  assert.equal(valides[0].prolongation, "inv-1");
});

test("le numéro de ligne rejetée est celui du fichier, pas celui des retenues", () => {
  const { rejetees } = trierDestinataires(
    [
      { email: "ok1@exemple.fr" },
      { email: "ok2@exemple.fr" },
      { email: "cassé" },
    ],
    rien(),
    MAINTENANT,
  );

  assert.equal(rejetees[0].ligne, 3);
});
