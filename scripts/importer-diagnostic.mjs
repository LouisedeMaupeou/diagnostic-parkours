/**
 * Import d'un diagnostic depuis un fichier de contenu (specs §4.3).
 *
 *   node --env-file=.env.local scripts/importer-diagnostic.mjs contenu/*.json
 *   node --env-file=.env.local scripts/importer-diagnostic.mjs contenu/x.json --simulation
 *
 * Options :
 *   --simulation   contrôle le fichier et affiche ce qui serait écrit, sans rien écrire
 *   --publier      importe les questions en statut `publie` au lieu de `a_verifier`
 *   --force        autorise la réécriture d'un diagnostic déjà passé par des élèves
 *
 * Trois principes :
 *
 *  1. **Rien n'est écrit si un contrôle échoue.** Le fichier est validé
 *     entièrement d'abord ; un seul défaut arrête tout. Mieux vaut un import
 *     refusé qu'un diagnostic à moitié en base.
 *  2. **L'import est idempotent** : clé `(matiere, niveau, version)` pour le
 *     diagnostic, `code` pour les compétences, `(partie, numero_externe)` pour
 *     les questions. Relancer deux fois ne crée pas de doublon.
 *  3. **Une question entre en `a_verifier`** (§4.4) : ses explications ont été
 *     rédigées hors du corrigé d'origine, elles doivent être relues par un
 *     humain avant qu'un élève les voie.
 */

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const TYPES = ["choix_unique", "choix_multiple", "saisie_courte", "ordre", "texte_libre"];
const TYPES_SAISIE = ["nombre", "texte", "fraction", "libre"];

// ---------------------------------------------------------------------------
// Contrôles
// ---------------------------------------------------------------------------

/**
 * Valide un fichier de contenu. Renvoie la liste des erreurs — vide si tout
 * va bien — et de quoi afficher un résumé.
 *
 * Les messages nomment la question fautive : un import refusé sans dire où
 * chercher fait perdre plus de temps qu'il n'en fait gagner.
 */
export function valider(doc, referentiels) {
  const erreurs = [];
  const avertissements = [];
  const e = (m) => erreurs.push(m);

  if (!referentiels.matieres.includes(doc.matiere))
    e(`matière inconnue : « ${doc.matiere} »`);
  if (!referentiels.niveaux.includes(doc.niveau))
    e(`niveau inconnu : « ${doc.niveau} »`);
  if (!doc.titre?.trim()) e("titre absent");
  if (!doc.consigneGenerale?.trim()) e("consigne générale absente");
  if (!(doc.dureeIndicativeMin > 0)) e("durée indicative absente ou nulle");

  // --- compétences
  const codes = new Set();
  for (const c of doc.competences ?? []) {
    if (!c.code) e("une compétence sans code");
    else if (codes.has(c.code)) e(`compétence en double : « ${c.code} »`);
    else codes.add(c.code);
    for (const champ of ["domaine", "libelle", "objectif", "chapitre"]) {
      if (!c[champ]?.trim())
        e(`compétence « ${c.code} » : ${champ} absent`);
    }
  }
  if (codes.size === 0) e("aucune compétence déclarée");

  // --- questions
  const utilisees = new Set();
  let nbQuestions = 0;
  let nbDefis = 0;
  let pointsTotal = 0;

  for (const [iP, partie] of (doc.parties ?? []).entries()) {
    const ouP = `partie ${iP + 1} (« ${partie.titre ?? "sans titre"} »)`;
    if (!partie.titre?.trim()) e(`${ouP} : titre absent`);
    if (!partie.questions?.length) e(`${ouP} : aucune question`);

    const numeros = new Set();
    for (const q of partie.questions ?? []) {
      const ou = `${ouP}, question « ${q.numeroExterne ?? q.numeroAffiche ?? "?"} »`;
      nbQuestions += 1;

      if (!q.numeroExterne) e(`${ou} : numeroExterne absent`);
      else if (numeros.has(q.numeroExterne))
        e(`${ou} : numeroExterne en double dans la partie`);
      else numeros.add(q.numeroExterne);

      if (!q.numeroAffiche) e(`${ou} : numeroAffiche absent`);
      if (!q.enonce?.trim()) e(`${ou} : énoncé absent`);
      if (!TYPES.includes(q.type)) e(`${ou} : type inconnu « ${q.type} »`);
      if (!q.explication?.trim()) e(`${ou} : explication absente (§7.2)`);

      // Compétences : obligatoires hors défi, interdites sur un défi (§5.5).
      const comps = q.competences ?? [];
      if (q.estDefi) {
        nbDefis += 1;
        if (comps.length > 0)
          e(`${ou} : une question Défi ne doit porter aucune compétence — elle est notée à part et n'entre pas dans les niveaux de maîtrise`);
      } else {
        if (comps.length === 0) e(`${ou} : aucune compétence rattachée`);
        for (const c of comps) {
          if (!codes.has(c)) e(`${ou} : compétence inconnue « ${c} »`);
          else utilisees.add(c);
        }
      }

      // --- par type
      if (q.type === "choix_unique" || q.type === "choix_multiple") {
        const options = q.options ?? [];
        if (options.length < 2) e(`${ou} : moins de deux options`);
        const justes = options.filter((o) => o.estCorrecte);
        if (q.type === "choix_unique" && justes.length !== 1)
          e(`${ou} : ${justes.length} option(s) correcte(s), une seule attendue`);
        if (q.type === "choix_multiple" && justes.length < 2)
          e(`${ou} : un choix multiple doit avoir au moins deux options correctes`);
        const lettres = new Set();
        for (const o of options) {
          if (!o.lettre) e(`${ou} : une option sans lettre`);
          else if (lettres.has(o.lettre))
            e(`${ou} : lettre d'option en double « ${o.lettre} »`);
          else lettres.add(o.lettre);
          if (!o.libelle?.trim()) e(`${ou} : option « ${o.lettre} » sans libellé`);
        }
        pointsTotal += q.estDefi ? 0 : (q.points ?? 1);
      } else if (q.type === "ordre") {
        const elements = q.elements ?? [];
        if (elements.length < 2) e(`${ou} : moins de deux éléments à ranger`);
        const positions = elements.map((el) => el.position).sort((a, b) => a - b);
        const attendu = elements.map((_, i) => i + 1);
        if (positions.join(",") !== attendu.join(","))
          e(`${ou} : les positions attendues doivent aller de 1 à ${elements.length} sans trou ni doublon`);
        pointsTotal += q.estDefi ? 0 : (q.points ?? 1);
      } else {
        const champs = q.champs ?? [];
        if (champs.length === 0) e(`${ou} : aucun champ de saisie`);
        for (const [i, ch] of champs.entries()) {
          const ouC = `${ou}, champ ${i + 1}`;
          if (!TYPES_SAISIE.includes(ch.typeSaisie))
            e(`${ouC} : type de saisie inconnu « ${ch.typeSaisie} »`);
          const acceptees = ch.reponsesAcceptees ?? [];
          const points = ch.points ?? 1;
          if (ch.typeSaisie === "libre") {
            if (acceptees.length > 0)
              e(`${ouC} : une zone de rédaction ne peut pas avoir de réponse attendue (§5.6)`);
            if (points !== 0)
              e(`${ouC} : une zone de rédaction doit valoir 0 point (§5.6)`);
          } else {
            if (acceptees.length === 0)
              e(`${ouC} : aucune réponse acceptée`);
            if (acceptees.some((r) => !String(r).trim()))
              e(`${ouC} : une réponse acceptée vide`);
            if (!(points > 0))
              e(`${ouC} : un champ noté doit valoir plus de 0 point`);
          }
          if (champs.length > 1 && !ch.libelle?.trim() && ch.typeSaisie !== "libre")
            e(`${ouC} : plusieurs champs, donc chacun a besoin d'un libellé`);
        }
        if (!q.estDefi)
          pointsTotal += champs.reduce((s, ch) => s + (ch.points ?? 1), 0);
      }
    }
  }

  // Une compétence de la grille que rien n'évalue est une promesse non tenue :
  // elle apparaîtrait dans le bilan sans jamais pouvoir changer de niveau.
  for (const c of codes) {
    if (!utilisees.has(c))
      e(`compétence « ${c} » déclarée mais évaluée par aucune question`);
  }

  if (nbDefis === 0)
    avertissements.push("aucune question Défi : c'est possible, mais vérifie que le sujet n'en prévoyait pas");

  return {
    erreurs,
    avertissements,
    resume: {
      questions: nbQuestions,
      defis: nbDefis,
      competences: codes.size,
      parties: (doc.parties ?? []).length,
      pointsTotal,
    },
  };
}

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------

async function ecrire(db, doc, { publier, force }) {
  const statut = publier ? "publie" : "a_verifier";

  // 1 — le diagnostic
  const { data: existant } = await db
    .from("diagnostics")
    .select("id")
    .eq("matiere", doc.matiere)
    .eq("niveau", doc.niveau)
    .eq("version", doc.version)
    .maybeSingle();

  // Réimporter remplace les champs de saisie, et `reponses.champ_id` est en
  // cascade : les réponses déjà données seraient effacées. On refuse, plutôt
  // que de détruire en silence le travail d'un élève.
  if (existant) {
    const { count } = await db
      .from("passations")
      .select("*", { count: "exact", head: true })
      .eq("diagnostic_id", existant.id);
    if ((count ?? 0) > 0 && !force) {
      throw new Error(
        `${count} passation(s) existent déjà sur ce diagnostic. Réimporter effacerait les réponses des élèves. Relancer avec --force si c'est bien ce que tu veux.`,
      );
    }
  }

  const { data: diagnostic, error: eD } = await db
    .from("diagnostics")
    .upsert(
      {
        ...(existant ? { id: existant.id } : {}),
        matiere: doc.matiere,
        niveau: doc.niveau,
        version: doc.version,
        titre: doc.titre,
        duree_indicative_min: doc.dureeIndicativeMin,
        consigne_generale: doc.consigneGenerale,
        materiel: doc.materiel ?? null,
        // `--publier` vaut pour le diagnostic entier : ses questions *et* son
        // drapeau. L'inverse est tout aussi voulu — réimporter sans
        // `--publier` repasse les questions en relecture, donc le diagnostic
        // doit cesser d'être publié. Un diagnostic marqué publié dont les
        // questions sont en relecture ne serait de toute façon pas jouable
        // (vue `diagnostics_jouables`), mais il mentirait à l'écran
        // d'administration.
        publie: Boolean(publier),
      },
      { onConflict: "matiere,niveau,version" },
    )
    .select("id")
    .single();
  if (eD) throw new Error(`diagnostic : ${eD.message}`);

  // 2 — les compétences, clé `code`
  const { data: competences, error: eC } = await db
    .from("competences")
    .upsert(
      doc.competences.map((c, i) => ({
        diagnostic_id: diagnostic.id,
        code: c.code,
        domaine: c.domaine,
        libelle: c.libelle,
        objectif: c.objectif,
        chapitre: c.chapitre,
        ordre: i + 1,
      })),
      { onConflict: "diagnostic_id,code" },
    )
    .select("id, code");
  if (eC) throw new Error(`compétences : ${eC.message}`);
  const idCompetence = new Map(competences.map((c) => [c.code, c.id]));

  // Une compétence en base que le fichier ne décrit plus n'est pas supprimée :
  // des bilans figés peuvent la référencer. On la signale, le choix reste
  // humain.
  const { data: enBase } = await db
    .from("competences")
    .select("code")
    .eq("diagnostic_id", diagnostic.id);
  const orphelines = (enBase ?? [])
    .map((c) => c.code)
    .filter((code) => !doc.competences.some((c) => c.code === code));

  // 3 — parties et questions
  let nbQuestions = 0;
  for (const [iP, partie] of doc.parties.entries()) {
    const { data: ligneP, error: eP } = await db
      .from("parties")
      .upsert(
        {
          diagnostic_id: diagnostic.id,
          ordre: iP + 1,
          titre: partie.titre,
          duree_min: partie.dureeMin ?? null,
          consigne: partie.consigne ?? null,
          titre_support: partie.titreSupport ?? null,
          texte_support: partie.texteSupport ?? null,
        },
        { onConflict: "diagnostic_id,ordre" },
      )
      .select("id")
      .single();
    if (eP) throw new Error(`partie « ${partie.titre} » : ${eP.message}`);

    for (const [iQ, q] of partie.questions.entries()) {
      const champs = q.champs ?? [];
      const points =
        q.type === "saisie_courte" || q.type === "texte_libre"
          ? champs.reduce((s, ch) => s + (ch.points ?? 1), 0)
          : (q.points ?? 1);

      const { data: ligneQ, error: eQ } = await db
        .from("questions")
        .upsert(
          {
            partie_id: ligneP.id,
            ordre: iQ + 1,
            numero_affiche: q.numeroAffiche,
            numero_externe: q.numeroExterne,
            section: q.section ?? null,
            type: q.type,
            enonce: q.enonce,
            points,
            est_defi: Boolean(q.estDefi),
            explication: q.explication ?? null,
            erreur_revelatrice: q.erreurRevelatrice ?? null,
            statut,
          },
          { onConflict: "partie_id,numero_externe" },
        )
        .select("id")
        .single();
      if (eQ) throw new Error(`question « ${q.numeroExterne} » : ${eQ.message}`);
      nbQuestions += 1;

      // Les enfants d'une question sont remplacés en bloc : c'est la seule
      // façon simple de refléter une correction du fichier (une option
      // retirée, un libellé changé) sans laisser de résidu.
      for (const table of ["options", "champs", "elements_ordre", "questions_competences"]) {
        const { error } = await db.from(table).delete().eq("question_id", ligneQ.id);
        if (error) throw new Error(`${table} de « ${q.numeroExterne} » : ${error.message}`);
      }

      if (q.options?.length) {
        const { error } = await db.from("options").insert(
          q.options.map((o, i) => ({
            question_id: ligneQ.id,
            lettre: o.lettre,
            libelle: o.libelle,
            est_correcte: Boolean(o.estCorrecte),
            ordre: i + 1,
          })),
        );
        if (error) throw new Error(`options de « ${q.numeroExterne} » : ${error.message}`);
      }

      if (champs.length) {
        const { error } = await db.from("champs").insert(
          champs.map((ch, i) => ({
            question_id: ligneQ.id,
            ordre: i + 1,
            libelle: ch.libelle ?? null,
            type_saisie: ch.typeSaisie,
            reponses_acceptees: ch.reponsesAcceptees ?? [],
            points: ch.points ?? 1,
            unite: ch.unite ?? null,
          })),
        );
        if (error) throw new Error(`champs de « ${q.numeroExterne} » : ${error.message}`);
      }

      if (q.elements?.length) {
        const { error } = await db.from("elements_ordre").insert(
          q.elements.map((el) => ({
            question_id: ligneQ.id,
            libelle: el.libelle,
            position_attendue: el.position,
          })),
        );
        if (error) throw new Error(`éléments de « ${q.numeroExterne} » : ${error.message}`);
      }

      if (q.competences?.length) {
        const { error } = await db.from("questions_competences").insert(
          q.competences.map((code) => ({
            question_id: ligneQ.id,
            competence_id: idCompetence.get(code),
          })),
        );
        if (error)
          throw new Error(`compétences de « ${q.numeroExterne} » : ${error.message}`);
      }
    }
  }

  return { diagnosticId: diagnostic.id, nbQuestions, orphelines, statut };
}

// ---------------------------------------------------------------------------
// Programme principal
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  const options = {
    simulation: args.includes("--simulation"),
    publier: args.includes("--publier"),
    force: args.includes("--force"),
  };
  const fichiers = args.filter((a) => !a.startsWith("--"));

  if (fichiers.length === 0) {
    console.error(
      "Usage : node --env-file=.env.local scripts/importer-diagnostic.mjs <fichier.json> [--simulation] [--publier] [--force]",
    );
    process.exit(2);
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

  const [{ data: matieres }, { data: niveaux }] = await Promise.all([
    db.from("matieres").select("code"),
    db.from("niveaux").select("code"),
  ]);
  const referentiels = {
    matieres: (matieres ?? []).map((m) => m.code),
    niveaux: (niveaux ?? []).map((n) => n.code),
  };
  if (referentiels.matieres.length === 0) {
    console.error(
      "Les référentiels sont vides : la migration `referentiels` n'a pas été appliquée.",
    );
    process.exitCode = 2;
    return;
  }

  let echec = false;

  for (const fichier of fichiers) {
    console.log(`\n=== ${fichier} ===`);
    let doc;
    try {
      doc = JSON.parse(readFileSync(fichier, "utf8"));
    } catch (err) {
      console.error(`  Fichier illisible : ${err.message}`);
      echec = true;
      continue;
    }

    const { erreurs, avertissements, resume } = valider(doc, referentiels);

    console.log(
      `  ${doc.titre} — ${resume.parties} parties, ${resume.questions} questions ` +
        `(dont ${resume.defis} défis), ${resume.competences} compétences, ` +
        `${resume.pointsTotal} points hors défis.`,
    );
    for (const a of avertissements) console.log(`  Attention : ${a}`);

    if (erreurs.length > 0) {
      console.error(`  ${erreurs.length} erreur(s) — rien ne sera écrit :`);
      for (const m of erreurs) console.error(`    - ${m}`);
      echec = true;
      continue;
    }
    console.log("  Contrôles au vert.");

    if (options.simulation) {
      console.log("  Simulation : aucune écriture.");
      continue;
    }

    try {
      const r = await ecrire(db, doc, options);
      console.log(
        `  Importé : ${r.nbQuestions} questions en statut « ${r.statut} ».`,
      );
      if (r.orphelines.length > 0) {
        console.log(
          `  Attention : ${r.orphelines.length} compétence(s) en base absente(s) du fichier, conservées car des bilans peuvent les référencer : ${r.orphelines.join(", ")}`,
        );
      }
    } catch (err) {
      console.error(`  Import interrompu : ${err.message}`);
      echec = true;
    }
  }

  console.log("");
  // `process.exitCode` plutôt que `process.exit()` : la sortie forcée pendant
  // que le client HTTP ferme ses sockets fait échouer une assertion de libuv
  // sur Windows, et le script se termine sur un message d'erreur alors que
  // tout s'est bien passé.
  process.exitCode = echec ? 1 : 0;
}

main().catch((e) => {
  console.error(`Échec : ${e.message}`);
  process.exitCode = 2;
});
