/**
 * Export de relecture d'un diagnostic (specs §4.4).
 *
 *   node --env-file=.env.local scripts/exporter-relecture.mjs
 *
 * Produit un fichier HTML autonome par diagnostic, dans `relecture/`, qui
 * montre **tout** ce qui a été importé : énoncés, options avec la bonne
 * réponse, réponses acceptées, explications, erreurs révélatrices,
 * compétences rattachées.
 *
 * Pourquoi un fichier plutôt qu'un écran : les questions entrent en
 * `a_verifier` parce que leurs explications ont été rédigées hors du corrigé
 * d'origine. Quelqu'un doit les lire avant qu'un élève les voie, et l'écran
 * d'administration n'arrive qu'à l'étape 8. Un document imprimable se relit
 * mieux qu'une base de données.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const echapper = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const paragraphes = (s) =>
  echapper(s)
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replaceAll("\n", "<br>")}</p>`)
    .join("");

function rendreQuestion(q, competencesParId) {
  const comps = (q.questions_competences ?? [])
    .map((qc) => competencesParId.get(qc.competence_id))
    .filter(Boolean);

  const blocs = [];

  if (q.options?.length) {
    blocs.push(
      `<ul class="options">${q.options
        .sort((a, b) => a.ordre - b.ordre)
        .map(
          (o) =>
            `<li class="${o.est_correcte ? "juste" : ""}">` +
            `<b>${echapper(o.lettre)}.</b> ${echapper(o.libelle)}` +
            `${o.est_correcte ? ' <span class="marque">réponse attendue</span>' : ""}</li>`,
        )
        .join("")}</ul>`,
    );
  }

  if (q.champs?.length) {
    blocs.push(
      `<table class="champs"><tbody>${q.champs
        .sort((a, b) => a.ordre - b.ordre)
        .map((c) => {
          const attendu =
            c.type_saisie === "libre"
              ? '<i>zone de rédaction — non notée</i>'
              : (c.reponses_acceptees ?? []).map(echapper).join("  ·  ");
          return (
            `<tr><th>${echapper(c.libelle ?? "Réponse")}</th>` +
            `<td class="juste">${attendu}${c.unite ? " " + echapper(c.unite) : ""}</td>` +
            `<td class="meta">${echapper(c.type_saisie)} — ${c.points} pt</td></tr>`
          );
        })
        .join("")}</tbody></table>`,
    );
  }

  if (q.elements_ordre?.length) {
    blocs.push(
      `<ol class="ordre">${q.elements_ordre
        .sort((a, b) => a.position_attendue - b.position_attendue)
        .map((el) => `<li>${echapper(el.libelle)}</li>`)
        .join("")}</ol>`,
    );
  }

  return `
    <article class="question${q.est_defi ? " defi" : ""}">
      <header>
        <span class="num">${echapper(q.numero_affiche)}</span>
        <span class="type">${echapper(q.type)}</span>
        ${q.est_defi ? '<span class="etiquette defi">Défi — noté à part</span>' : ""}
        <span class="etiquette statut-${echapper(q.statut)}">${echapper(q.statut)}</span>
        <span class="points">${q.points} pt</span>
      </header>
      <div class="enonce">${paragraphes(q.enonce)}</div>
      ${blocs.join("")}
      ${q.explication ? `<div class="expli"><b>Explication montrée à l'élève</b>${paragraphes(q.explication)}</div>` : '<div class="manque">Aucune explication</div>'}
      ${q.erreur_revelatrice ? `<div class="erreur"><b>Erreur révélatrice</b>${paragraphes(q.erreur_revelatrice)}</div>` : ""}
      <div class="comps">${
        comps.length
          ? comps.map((c) => `<span class="pastille">${echapper(c.libelle)}</span>`).join("")
          : q.est_defi
            ? '<span class="meta">aucune compétence — c\'est la règle pour un défi</span>'
            : '<span class="manque">aucune compétence rattachée</span>'
      }</div>
    </article>`;
}

const STYLE = `
  :root { color-scheme: light; }
  body { font: 15px/1.6 system-ui, sans-serif; color: #263238; max-width: 940px; margin: 0 auto; padding: 24px; }
  h1 { font-size: 1.8rem; margin-bottom: .2em; }
  h2 { margin-top: 2.4em; border-bottom: 2px solid #e2e8f3; padding-bottom: .3em; }
  h3 { margin-top: 1.8em; color: #475569; font-size: 1rem; text-transform: uppercase; letter-spacing: .04em; }
  .chapeau { color: #475569; }
  .question { border: 1px solid #e2e8f3; border-radius: 12px; padding: 14px 18px; margin: 14px 0; }
  .question.defi { background: #fffdf5; border-color: #ffc53d; }
  .question > header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: .5em; }
  .num { font-weight: 800; font-size: 1.1rem; }
  .type, .points, .meta { color: #64748b; font-size: .82rem; }
  .etiquette { font-size: .72rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #e2e8f3; }
  .etiquette.statut-a_verifier { background: #ffe8a3; }
  .etiquette.statut-publie { background: #c9ecd5; }
  .etiquette.defi { background: #ffd98a; }
  .enonce p { margin: .3em 0; }
  ul.options { list-style: none; padding: 0; margin: .6em 0; }
  ul.options li { padding: 3px 8px; border-radius: 6px; }
  .juste { background: #e8f5ec; font-weight: 600; }
  .marque { font-size: .72rem; font-weight: 700; color: #15713c; }
  table.champs { border-collapse: collapse; margin: .6em 0; width: 100%; }
  table.champs th { text-align: left; font-weight: 600; padding: 4px 10px 4px 0; width: 34%; vertical-align: top; }
  table.champs td { padding: 4px 8px; vertical-align: top; }
  ol.ordre { background: #e8f5ec; border-radius: 8px; padding: 8px 8px 8px 32px; margin: .6em 0; }
  .expli, .erreur { margin-top: .7em; font-size: .94rem; }
  .expli b, .erreur b { display: block; font-size: .74rem; text-transform: uppercase; letter-spacing: .04em; color: #64748b; }
  .erreur { color: #8a3b30; }
  .comps { margin-top: .7em; display: flex; gap: 6px; flex-wrap: wrap; }
  .pastille { background: #eef2ff; border-radius: 999px; padding: 2px 10px; font-size: .78rem; }
  .manque { color: #c43d2f; font-weight: 700; }
  .support { background: #f6f8fd; border-left: 4px solid #2563eb; padding: 10px 16px; border-radius: 0 8px 8px 0; }
  .grille { border-collapse: collapse; width: 100%; font-size: .9rem; }
  .grille th, .grille td { border-bottom: 1px solid #e2e8f3; text-align: left; padding: 5px 8px; vertical-align: top; }
  @media print { .question { break-inside: avoid; } }
`;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    console.error("Variables Supabase absentes (node --env-file=.env.local …).");
    process.exitCode = 2;
    return;
  }
  const db = createClient(url, cle, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: diagnostics, error } = await db
    .from("diagnostics")
    .select("id, titre, matiere, niveau, version, duree_indicative_min, consigne_generale, materiel, publie")
    .order("matiere");
  if (error) throw new Error(error.message);

  mkdirSync("relecture", { recursive: true });

  for (const d of diagnostics ?? []) {
    const { data: competences } = await db
      .from("competences")
      .select("id, code, domaine, libelle, objectif, chapitre, ordre")
      .eq("diagnostic_id", d.id)
      .order("ordre");
    const parId = new Map((competences ?? []).map((c) => [c.id, c]));

    const { data: parties } = await db
      .from("parties")
      .select("id, ordre, titre, duree_min, consigne, titre_support, texte_support")
      .eq("diagnostic_id", d.id)
      .order("ordre");

    let nbQuestions = 0;
    let sections = "";
    for (const p of parties ?? []) {
      const { data: questions } = await db
        .from("questions")
        .select(
          "id, ordre, numero_affiche, numero_externe, section, type, enonce, points, est_defi, explication, erreur_revelatrice, statut," +
            "options(lettre, libelle, est_correcte, ordre)," +
            "champs(ordre, libelle, type_saisie, reponses_acceptees, points, unite)," +
            "elements_ordre(libelle, position_attendue)," +
            "questions_competences(competence_id)",
        )
        .eq("partie_id", p.id)
        .order("ordre");

      nbQuestions += questions?.length ?? 0;
      let derniereSection = null;
      const corps = (questions ?? [])
        .map((q) => {
          let entete = "";
          if (q.section && q.section !== derniereSection) {
            derniereSection = q.section;
            entete = `<h3>${echapper(q.section)}</h3>`;
          }
          return entete + rendreQuestion(q, parId);
        })
        .join("");

      sections += `
        <h2>Partie ${p.ordre} — ${echapper(p.titre)}${p.duree_min ? ` <span class="meta">(${p.duree_min} min)</span>` : ""}</h2>
        ${p.consigne ? `<p class="chapeau">${echapper(p.consigne)}</p>` : ""}
        ${p.texte_support ? `<div class="support">${p.titre_support ? `<b>${echapper(p.titre_support)}</b>` : ""}${paragraphes(p.texte_support)}</div>` : ""}
        ${corps}`;
    }

    const grille = `
      <h2>Grille de compétences (${competences?.length ?? 0})</h2>
      <table class="grille"><thead><tr><th>Domaine</th><th>Compétence</th><th>Objectif affiché si elle n'est pas maîtrisée</th><th>Chapitre</th></tr></thead>
      <tbody>${(competences ?? [])
        .map(
          (c) =>
            `<tr><td>${echapper(c.domaine)}</td><td>${echapper(c.libelle)}</td><td>${echapper(c.objectif)}</td><td>${echapper(c.chapitre)}</td></tr>`,
        )
        .join("")}</tbody></table>`;

    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<title>Relecture — ${echapper(d.titre)}</title><style>${STYLE}</style></head><body>
<h1>${echapper(d.titre)}</h1>
<p class="chapeau">Version ${d.version} — ${nbQuestions} questions — durée indicative ${d.duree_indicative_min} min — ${d.publie ? "publié" : "non publié"}.<br>
Document de relecture : il montre les réponses attendues. Ne pas le transmettre à un élève.</p>
<div class="support"><b>Consigne générale</b>${paragraphes(d.consigne_generale)}${d.materiel ? `<b>Matériel</b>${paragraphes(d.materiel)}` : ""}</div>
${grille}
${sections}
</body></html>`;

    const chemin = `relecture/${d.matiere}-${d.niveau}-v${d.version}.html`;
    writeFileSync(chemin, html, "utf8");
    console.log(`${chemin} — ${nbQuestions} questions, ${competences?.length ?? 0} compétences.`);
  }
}

main().catch((e) => {
  console.error(`Échec : ${e.message}`);
  process.exitCode = 2;
});
