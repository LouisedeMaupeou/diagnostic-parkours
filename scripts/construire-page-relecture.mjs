/**
 * Assemble la page de relecture : le modèle HTML + les données extraites de
 * la base (§4.4).
 *
 *   node --env-file=.env.local scripts/exporter-relecture-json.mjs
 *   node scripts/construire-page-relecture.mjs
 *
 * Les données sont **inscrites dans la page** plutôt que chargées à côté :
 * 75 questions tiennent largement sous la limite, et la page s'affiche
 * complète dès le premier écran, sans attendre une requête.
 *
 * Le chevron ouvrant des données est échappé en `\u003c` : du JSON placé
 * dans un `<script>`
 * fermerait la balise sur une chaîne contenant `</script>`, et aucun contenu
 * de diagnostic n'a de raison d'en contenir — mais on ne le laisse pas au
 * hasard.
 */

import { readFileSync, writeFileSync } from "node:fs";

const modele = readFileSync("scripts/modele-relecture.html", "utf8");
const donnees = readFileSync("relecture/donnees.json", "utf8");

if (!modele.includes("/*DONNEES*/")) {
  throw new Error("Le modèle (scripts/modele-relecture.html) ne contient plus le repère /*DONNEES*/.");
}

const page = modele.replace("/*DONNEES*/", donnees.replace(/</g, "\\u003c"));
writeFileSync("relecture/index.html", page);

console.log(
  `  relecture/index.html — ${Math.round(page.length / 1024)} Ko ` +
    `(dont ${Math.round(donnees.length / 1024)} Ko de données).`,
);
