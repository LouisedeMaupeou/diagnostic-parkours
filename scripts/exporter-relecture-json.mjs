/**
 * Extrait les deux diagnostics en JSON, pour la page de relecture (§4.4).
 *
 *   node --env-file=.env.local scripts/exporter-relecture-json.mjs
 *
 * La source est la **base**, pas les fichiers de contenu : c'est ce qui est
 * réellement servi aux élèves qu'il faut relire, pas ce qu'on a eu l'intention
 * d'importer.
 *
 * Le fichier produit contient tout le corrigé. Il est ignoré par git comme le
 * reste du dossier `relecture/`.
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const { data: diagnostics, error } = await db
  .from("diagnostics")
  .select("id, titre, matiere, niveau, version, publie, consigne_generale")
  .order("matiere");
if (error) throw new Error(error.message);

const sortie = [];

for (const d of diagnostics) {
  const { data: competences } = await db
    .from("competences")
    .select("id, code, domaine, libelle, chapitre, objectif")
    .eq("diagnostic_id", d.id);
  const parCompetence = new Map((competences ?? []).map((c) => [c.id, c]));

  const { data: parties } = await db
    .from("parties")
    .select("id, ordre, titre, consigne, titre_support, texte_support")
    .eq("diagnostic_id", d.id)
    .order("ordre");

  const partiesSortie = [];

  for (const p of parties ?? []) {
    const { data: questions } = await db
      .from("questions")
      .select(
        "id, ordre, numero_affiche, section, type, enonce, points, est_defi, statut, explication, erreur_revelatrice, " +
          "options(lettre, libelle, est_correcte, ordre), " +
          "champs(ordre, libelle, type_saisie, reponses_acceptees, unite), " +
          "elements_ordre(libelle, position_attendue), " +
          "questions_competences(competence_id)",
      )
      .eq("partie_id", p.id)
      .order("ordre");

    partiesSortie.push({
      ordre: p.ordre,
      titre: p.titre,
      consigne: p.consigne,
      titreSupport: p.titre_support,
      texteSupport: p.texte_support,
      questions: (questions ?? []).map((q) => ({
        id: q.id,
        numero: q.numero_affiche,
        section: q.section,
        type: q.type,
        enonce: q.enonce,
        points: Number(q.points),
        estDefi: q.est_defi,
        statut: q.statut,
        explication: q.explication,
        erreurRevelatrice: q.erreur_revelatrice,
        competences: (q.questions_competences ?? [])
          .map((qc) => parCompetence.get(qc.competence_id))
          .filter(Boolean)
          .map((c) => ({ code: c.code, domaine: c.domaine, libelle: c.libelle, chapitre: c.chapitre })),
        options: (q.options ?? [])
          .sort((a, b) => a.ordre - b.ordre)
          .map((o) => ({ lettre: o.lettre, libelle: o.libelle, correcte: o.est_correcte })),
        champs: (q.champs ?? [])
          .sort((a, b) => a.ordre - b.ordre)
          .map((c) => ({
            libelle: c.libelle,
            typeSaisie: c.type_saisie,
            unite: c.unite,
            acceptees: c.reponses_acceptees ?? [],
          })),
        ordreAttendu: (q.elements_ordre ?? [])
          .sort((a, b) => a.position_attendue - b.position_attendue)
          .map((e) => e.libelle),
      })),
    });
  }

  sortie.push({
    matiere: d.matiere,
    niveau: d.niveau,
    titre: d.titre,
    version: d.version,
    publie: d.publie,
    consigneGenerale: d.consigne_generale,
    parties: partiesSortie,
  });
}

mkdirSync("relecture", { recursive: true });
writeFileSync("relecture/donnees.json", JSON.stringify(sortie));

const total = sortie.reduce(
  (n, d) => n + d.parties.reduce((m, p) => m + p.questions.length, 0),
  0,
);
console.log(`  relecture/donnees.json — ${sortie.length} diagnostics, ${total} questions.`);
for (const d of sortie) {
  const n = d.parties.reduce((m, p) => m + p.questions.length, 0);
  const aVerifier = d.parties.reduce(
    (m, p) => m + p.questions.filter((q) => q.statut === "a_verifier").length,
    0,
  );
  console.log(
    `    ${d.matiere}/${d.niveau} : ${n} questions, ${aVerifier} en relecture, ${d.publie ? "publié" : "non publié"}`,
  );
}
