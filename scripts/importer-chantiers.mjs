/**
 * Import des chantiers d'un diagnostic et des pages du livret Parkours
 * (specs §4.1, §7.3).
 *
 *   node --env-file=.env.local scripts/importer-chantiers.mjs contenu/chantiers-francais-6e-v1.json --simulation
 *   node --env-file=.env.local scripts/importer-chantiers.mjs contenu/chantiers-francais-6e-v1.json
 *
 * Un script à part de `importer-diagnostic.mjs`, et c'est voulu : réimporter
 * un diagnostic déjà passé par des élèves exige `--force` et remplace ses
 * champs de saisie. Rattacher des compétences à des chantiers ne touche ni
 * aux questions ni aux réponses ; cela ne doit pas obliger à prendre ce
 * risque.
 *
 * Mêmes principes que l'import d'un diagnostic :
 *
 *  1. **rien n'est écrit si un contrôle échoue** — chaque compétence du
 *     diagnostic doit appartenir à exactement un chantier déclaré, et le
 *     fichier ne peut nommer aucune compétence inconnue ;
 *  2. **idempotent** : clé `(diagnostic, code)` pour un chantier, `code` pour
 *     une compétence. Relancer ne crée pas de doublon ;
 *  3. **les bilans déjà rendus ne bougent pas** : ils sont figés (§6.4), et
 *     ce script n'écrit que du contenu.
 */

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

/**
 * Valide le fichier contre les compétences du diagnostic en base. Renvoie la
 * liste des erreurs, vide si tout va bien.
 */
export function valider(doc, codesEnBase) {
  const erreurs = [];
  const e = (m) => erreurs.push(m);

  const chantiers = doc.chantiers ?? [];
  if (chantiers.length === 0) e("aucun chantier déclaré");

  const codesChantiers = new Set();
  for (const ch of chantiers) {
    if (!ch.code?.trim()) e("un chantier sans code");
    else if (codesChantiers.has(ch.code)) e(`chantier en double : « ${ch.code} »`);
    else codesChantiers.add(ch.code);
    if (!ch.libelle?.trim()) e(`chantier « ${ch.code} » : libellé absent`);
    if (!Number.isInteger(ch.ordre)) e(`chantier « ${ch.code} » : ordre absent`);
    if (typeof ch.prioritaire !== "boolean")
      e(`chantier « ${ch.code} » : « prioritaire » doit valoir true ou false`);
  }

  const rattachees = doc.competences ?? {};
  for (const [code, c] of Object.entries(rattachees)) {
    if (!codesEnBase.has(code))
      e(`compétence « ${code} » inconnue dans ce diagnostic`);
    if (!codesChantiers.has(c.chantier))
      e(`compétence « ${code} » : chantier « ${c.chantier} » non déclaré`);
    if (c.livretPages !== undefined && c.livretPages !== null && !String(c.livretPages).trim())
      e(`compétence « ${code} » : pages du livret vides (mettre null s'il n'y en a pas)`);
  }
  for (const code of codesEnBase) {
    if (!(code in rattachees))
      e(`compétence « ${code} » rattachée à aucun chantier : son résultat disparaîtrait du bilan`);
  }

  const utilises = new Set(Object.values(rattachees).map((c) => c.chantier));
  for (const code of codesChantiers) {
    if (!utilises.has(code)) e(`chantier « ${code} » sans aucune compétence`);
  }

  return erreurs;
}

async function main() {
  const args = process.argv.slice(2);
  const simulation = args.includes("--simulation");
  const fichiers = args.filter((a) => !a.startsWith("--"));
  if (fichiers.length !== 1) {
    console.error(
      "Usage : node --env-file=.env.local scripts/importer-chantiers.mjs <fichier.json> [--simulation]",
    );
    process.exitCode = 2;
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    console.error(
      "NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont nécessaires (node --env-file=.env.local …).",
    );
    process.exitCode = 2;
    return;
  }
  const db = createClient(url, cle, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const doc = JSON.parse(readFileSync(fichiers[0], "utf8"));

  const { data: diagnostic, error: eD } = await db
    .from("diagnostics")
    .select("id, titre")
    .eq("matiere", doc.matiere)
    .eq("niveau", doc.niveau)
    .eq("version", doc.version)
    .maybeSingle();
  if (eD) throw new Error(`diagnostic : ${eD.message}`);
  if (!diagnostic)
    throw new Error(
      `aucun diagnostic ${doc.matiere} / ${doc.niveau} / version ${doc.version} en base`,
    );

  const { data: competences, error: eC } = await db
    .from("competences")
    .select("id, code")
    .eq("diagnostic_id", diagnostic.id);
  if (eC) throw new Error(`compétences : ${eC.message}`);
  const idParCode = new Map(competences.map((c) => [c.code, c.id]));

  console.log(`\n=== ${diagnostic.titre} ===`);
  const erreurs = valider(doc, new Set(idParCode.keys()));
  if (erreurs.length > 0) {
    console.error(`  ${erreurs.length} erreur(s) — rien ne sera écrit :`);
    for (const m of erreurs) console.error(`    - ${m}`);
    process.exitCode = 1;
    return;
  }

  for (const ch of [...doc.chantiers].sort((a, b) => a.ordre - b.ordre)) {
    const codes = Object.entries(doc.competences)
      .filter(([, c]) => c.chantier === ch.code)
      .map(([code, c]) => `${code} (p. ${c.livretPages ?? "—"})`);
    console.log(
      `  ${ch.ordre}. ${ch.libelle}${ch.prioritaire ? " — prioritaire" : ""} : ${codes.join(", ")}`,
    );
  }
  console.log("  Contrôles au vert.");

  if (simulation) {
    console.log("  Simulation : aucune écriture.\n");
    return;
  }

  const { data: ecrits, error: eE } = await db
    .from("chantiers")
    .upsert(
      doc.chantiers.map((ch) => ({
        diagnostic_id: diagnostic.id,
        code: ch.code,
        libelle: ch.libelle,
        ordre: ch.ordre,
        prioritaire: ch.prioritaire,
      })),
      { onConflict: "diagnostic_id,code" },
    )
    .select("id, code");
  if (eE) throw new Error(`chantiers : ${eE.message}`);
  const idChantier = new Map(ecrits.map((c) => [c.code, c.id]));

  // Une compétence à la fois : il n'y en a que quelques dizaines, et un
  // `upsert` groupé sur `competences` exigerait de renvoyer toutes ses
  // colonnes obligatoires, au risque d'en réécrire une par erreur.
  for (const [code, c] of Object.entries(doc.competences)) {
    const { error } = await db
      .from("competences")
      .update({
        chantier_id: idChantier.get(c.chantier),
        livret_pages: c.livretPages ?? null,
      })
      .eq("id", idParCode.get(code));
    if (error) throw new Error(`compétence « ${code} » : ${error.message}`);
  }

  console.log(
    `  Importé : ${ecrits.length} chantiers, ${Object.keys(doc.competences).length} compétences rattachées.\n`,
  );
}

main().catch((e) => {
  console.error(`Échec : ${e.message}`);
  process.exitCode = 2;
});
