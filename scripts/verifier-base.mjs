/**
 * Contrôle de la base distante (specs §4.2, §12).
 *
 * Le SQL de ce dépôt n'est couvert par aucun test : il n'y a pas de PostgreSQL
 * local, et une migration ne se découvre fausse qu'une fois poussée. Ce script
 * est le filet — il relit la base *telle qu'elle est* et vérifie les
 * invariants qui coûteraient le plus cher à casser :
 *
 *   1. les tables attendues existent ;
 *   2. la RLS est active sur chacune ;
 *   3. aucun privilège sur le contenu et le corrigé pour `anon` et
 *      `authenticated` — ni lignes, ni structure ;
 *   4. `profils.role` n'est pas modifiable par son titulaire ;
 *   5. les privilèges par défaut du schéma sont inversés, pour qu'une table
 *      future naisse fermée ;
 *   6. les référentiels sont peuplés et concordent avec le TypeScript ;
 *   7. la fonction de recherche du personnel reste fermée par défaut ;
 *   8. le rôle admin reste adossé à la liste blanche, et un compte se ferme.
 *
 * Usage :
 *   node --env-file=.env.local scripts/verifier-base.mjs
 *   node scripts/verifier-base.mjs "postgresql://..."
 */

import pg from "pg";

const TABLES_ATTENDUES = [
  "matieres", "niveaux", "diagnostics", "parties", "questions", "options",
  "champs", "elements_ordre", "competences", "questions_competences",
  "profils", "eleves", "administrateurs_autorises", "campagnes",
  "invitations", "passations", "reponses", "resultats_competences",
  "objectifs", "journal_consultations", "invitations_personnel",
  "chantiers", "resultats_chantiers",
];

/** Le contenu et le corrigé : aucun rôle public ne doit y toucher (§4.2). */
const TABLES_FERMEES = [
  "matieres", "niveaux", "diagnostics", "competences", "parties", "questions",
  "options", "champs", "elements_ordre", "questions_competences",
  "administrateurs_autorises", "campagnes", "invitations", "reponses",
  "journal_consultations", "invitations_personnel", "chantiers",
];

/** Les seules colonnes de `profils` qu'un utilisateur peut modifier (§12). */
const COLONNES_PROFIL_MODIFIABLES = ["parent_prenom", "parent_nom", "telephone"];

const MATIERES = ["mathematiques", "francais"];
const NIVEAUX = ["6e", "5e", "4e", "3e", "2nde", "1ere", "terminale"];

function urlBase() {
  const argument = process.argv[2];
  if (argument) return argument;

  const motDePasse = process.env.SUPABASE_DB_PASSWORD;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const region = process.env.SUPABASE_DB_REGION ?? "eu-central-1";
  const ref = url?.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];

  if (!motDePasse || !ref) {
    throw new Error(
      "Impossible de construire l'URL : passer la chaîne de connexion en " +
        "argument, ou renseigner NEXT_PUBLIC_SUPABASE_URL et " +
        "SUPABASE_DB_PASSWORD (node --env-file=.env.local …).",
    );
  }

  return `postgresql://postgres.${ref}:${encodeURIComponent(motDePasse)}@aws-1-${region}.pooler.supabase.com:5432/postgres`;
}

const resultats = [];
const noter = (ok, titre, detail) => resultats.push({ ok, titre, detail });

async function main() {
  const client = new pg.Client({
    connectionString: urlBase(),
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  // 1 & 2 — tables présentes, RLS active
  {
    const { rows } = await client.query(
      `select c.relname as table, c.relrowsecurity as rls
         from pg_class c
         join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'`,
    );
    const presentes = new Map(rows.map((r) => [r.table, r.rls]));
    const manquantes = TABLES_ATTENDUES.filter((t) => !presentes.has(t));
    noter(
      manquantes.length === 0,
      "Tables du schéma",
      manquantes.length === 0
        ? `${TABLES_ATTENDUES.length} tables présentes.`
        : `absentes : ${manquantes.join(", ")}`,
    );

    const sansRls = TABLES_ATTENDUES.filter(
      (t) => presentes.has(t) && !presentes.get(t),
    );
    noter(
      sansRls.length === 0,
      "RLS active",
      sansRls.length === 0
        ? "Toutes les tables ont la RLS activée."
        : `sans RLS : ${sansRls.join(", ")}`,
    );
  }

  // 3 — aucun privilège public sur le contenu et le corrigé
  {
    const { rows } = await client.query(
      `select table_name, grantee, privilege_type
         from information_schema.role_table_grants
        where table_schema = 'public'
          and grantee in ('anon', 'authenticated')
          and table_name = any($1)`,
      [TABLES_FERMEES],
    );
    noter(
      rows.length === 0,
      "Contenu et corrigé fermés",
      rows.length === 0
        ? `Aucun privilège pour anon/authenticated sur les ${TABLES_FERMEES.length} tables de contenu.`
        : rows
            .map((r) => `${r.grantee} a ${r.privilege_type} sur ${r.table_name}`)
            .join(" ; "),
    );

    const { rows: vue } = await client.query(
      `select grantee, privilege_type
         from information_schema.role_table_grants
        where table_schema = 'public'
          and table_name = 'diagnostics_jouables'
          and grantee in ('anon', 'authenticated')`,
    );
    noter(
      vue.length === 0,
      "Vue diagnostics_jouables fermée",
      vue.length === 0
        ? "Aucun privilège public sur la vue."
        : vue.map((r) => `${r.grantee} a ${r.privilege_type}`).join(" ; "),
    );
  }

  // 4 — `profils.role` non modifiable par son titulaire
  {
    const { rows } = await client.query(
      `select column_name
         from information_schema.column_privileges
        where table_schema = 'public'
          and table_name = 'profils'
          and grantee = 'authenticated'
          and privilege_type = 'UPDATE'
        order by column_name`,
    );
    const colonnes = rows.map((r) => r.column_name);
    const inattendues = colonnes.filter(
      (c) => !COLONNES_PROFIL_MODIFIABLES.includes(c),
    );
    noter(
      inattendues.length === 0 && colonnes.length > 0,
      "profils : le rôle ne s'auto-attribue pas",
      inattendues.length > 0
        ? `colonnes modifiables de trop : ${inattendues.join(", ")}`
        : `Modifiables : ${colonnes.join(", ")}.`,
    );
  }

  // 5 — privilèges par défaut inversés
  //
  // On ne regarde que les défauts du rôle qui crée réellement nos objets :
  // `postgres`, celui sous lequel tournent les migrations et l'éditeur SQL du
  // tableau de bord. Le projet porte aussi des défauts au nom de
  // `supabase_admin`, rôle interne de la plateforme qui ne crée aucune de nos
  // tables : les compter ferait échouer le contrôle sans raison. Vérifié à la
  // main le 02/12/2026 sur une table témoin — créée par `postgres`, elle
  // n'accorde rien à anon ni authenticated.
  {
    const { rows } = await client.query(
      `select unnest(d.defaclacl)::text as acl
         from pg_default_acl d
         join pg_namespace n on n.oid = d.defaclnamespace
         join pg_roles r on r.oid = d.defaclrole
        where n.nspname = 'public'
          and d.defaclobjtype = 'r'
          and r.rolname = 'postgres'`,
    );
    const fuites = rows
      .map((r) => r.acl)
      .filter((acl) => /^(anon|authenticated)=/.test(acl));
    noter(
      fuites.length === 0,
      "Privilèges par défaut",
      fuites.length === 0
        ? "Une table créée plus tard par les migrations naîtra fermée à anon et authenticated."
        : `privilèges par défaut encore accordés : ${fuites.join(", ")}`,
    );
  }

  // 6 — référentiels peuplés et concordants avec le TypeScript
  {
    const { rows: m } = await client.query("select code from public.matieres");
    const { rows: n } = await client.query("select code from public.niveaux");
    const ecarts = [];
    for (const [quoi, attendus, enBase] of [
      ["matières", MATIERES, m.map((r) => r.code)],
      ["niveaux", NIVEAUX, n.map((r) => r.code)],
    ]) {
      const absents = attendus.filter((c) => !enBase.includes(c));
      const enTrop = enBase.filter((c) => !attendus.includes(c));
      if (absents.length) ecarts.push(`${quoi} absentes : ${absents.join(", ")}`);
      if (enTrop.length) ecarts.push(`${quoi} en trop : ${enTrop.join(", ")}`);
    }
    noter(
      ecarts.length === 0,
      "Référentiels",
      ecarts.length === 0
        ? `${m.length} matières et ${n.length} niveaux, conformes au TypeScript.`
        : ecarts.join(" ; "),
    );
  }

  // 7 — cohérence du contenu importé (§4.3, §5.5)
  //
  // Les mêmes règles que l'importeur, mais vérifiées sur la base : un contenu
  // peut aussi arriver par un autre chemin — une correction à la main dans
  // l'éditeur SQL, un import interrompu — et c'est l'état réel qui décide de
  // ce que l'élève verra.
  {
    const { rows: diags } = await client.query(
      `select d.id, d.matiere, d.niveau, d.publie,
              (select count(*) from public.parties p where p.diagnostic_id = d.id) as parties,
              (select count(*) from public.questions q
                 join public.parties p on p.id = q.partie_id
                where p.diagnostic_id = d.id) as questions,
              (select count(*) from public.competences c where c.diagnostic_id = d.id) as competences
         from public.diagnostics d order by d.matiere`,
    );

    const { rows: sansCompetence } = await client.query(
      `select q.numero_externe, p.titre
         from public.questions q
         join public.parties p on p.id = q.partie_id
        where not q.est_defi
          and not exists (select 1 from public.questions_competences qc where qc.question_id = q.id)`,
    );
    const { rows: defiAvecCompetence } = await client.query(
      `select q.numero_externe
         from public.questions q
        where q.est_defi
          and exists (select 1 from public.questions_competences qc where qc.question_id = q.id)`,
    );
    const { rows: competenceSansQuestion } = await client.query(
      `select c.code
         from public.competences c
        where not exists (select 1 from public.questions_competences qc where qc.competence_id = c.id)`,
    );
    const { rows: publieeSansExplication } = await client.query(
      `select q.numero_externe
         from public.questions q
        where q.statut = 'publie' and coalesce(trim(q.explication), '') = ''`,
    );

    const soucis = [
      ...sansCompetence.map(
        (r) => `question ${r.numero_externe} (${r.titre}) sans compétence`,
      ),
      ...defiAvecCompetence.map(
        (r) => `le défi ${r.numero_externe} porte une compétence, or un défi est noté à part`,
      ),
      ...competenceSansQuestion.map(
        (r) => `compétence « ${r.code} » évaluée par aucune question`,
      ),
      ...publieeSansExplication.map(
        (r) => `question ${r.numero_externe} publiée sans explication`,
      ),
    ];

    noter(
      soucis.length === 0,
      "Cohérence du contenu",
      soucis.length === 0
        ? diags.length === 0
          ? "Aucun diagnostic en base."
          : diags
              .map(
                (d) =>
                  `${d.matiere}/${d.niveau} : ${d.parties} parties, ${d.questions} questions, ${d.competences} compétences${d.publie ? "" : " (non publié)"}`,
              )
              .join(" ; ")
        : soucis.slice(0, 8).join(" ; ") +
          (soucis.length > 8 ? ` … et ${soucis.length - 8} autre(s)` : ""),
    );
  }

  // 7 — la recherche du personnel est fermée par défaut (§10)
  {
    const { rows } = await client.query(
      `select p.proname,
              p.prosecdef                                   as definer,
              p.proconfig                                   as config,
              pg_get_functiondef(p.oid)                     as corps,
              has_function_privilege('anon', p.oid, 'execute')          as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as authentifie
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'rechercher_passations'`,
    );

    const f = rows[0];
    const soucis = [];
    if (!f) soucis.push("la fonction rechercher_passations est absente");
    else {
      // SECURITY DEFINER : la fonction lit `auth.users` et `invitations`, que
      // personne d'autre ne peut lire. Son seul garde-fou est l'appel à
      // `est_personnel()` dans son corps — s'il disparaissait, toute personne
      // connectée lirait le fichier des élèves.
      if (!f.definer) soucis.push("elle n'est plus SECURITY DEFINER");
      if (!/est_personnel\(\)/.test(f.corps))
        soucis.push("elle n'appelle plus est_personnel() : garde-fou perdu");
      if (!(f.config ?? []).some((c) => c.startsWith("search_path=")))
        soucis.push("son search_path n'est pas figé");
      if (f.anon) soucis.push("anon peut l'exécuter");
      if (!f.authentifie)
        soucis.push("authenticated ne peut pas l'exécuter : la recherche ne marchera pas");
    }

    noter(
      soucis.length === 0,
      "Recherche du personnel",
      soucis.length === 0
        ? "rechercher_passations : SECURITY DEFINER, search_path figé, est_personnel() en garde, fermée à anon."
        : soucis.join(" ; "),
    );
  }

  // 8 — le rôle admin reste adossé à la liste blanche, et un compte se ferme
  {
    const { rows } = await client.query(
      `select p.proname, pg_get_functiondef(p.oid) as corps
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in ('est_admin', 'est_personnel')`,
    );
    const corps = Object.fromEntries(rows.map((r) => [r.proname, r.corps]));

    const { rows: colonnes } = await client.query(
      `select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'profils'
          and column_name = 'desactive_le'`,
    );

    const soucis = [];
    if (colonnes.length === 0)
      soucis.push("profils.desactive_le est absente : un compte ne se ferme plus");
    if (!corps.est_admin) soucis.push("est_admin est absente");
    else {
      // Sans cette jointure, retirer une adresse de la liste blanche ne
      // retirerait plus rien : le rôle écrit dans `profils` ferait seul loi,
      // et la liste blanche ne serait qu'un souvenir (§11).
      if (!/administrateurs_autorises/.test(corps.est_admin))
        soucis.push("est_admin ne consulte plus administrateurs_autorises");
      if (!/desactive_le/.test(corps.est_admin))
        soucis.push("est_admin ignore les comptes désactivés");
    }
    if (!corps.est_personnel) soucis.push("est_personnel est absente");
    else if (!/desactive_le/.test(corps.est_personnel))
      soucis.push("est_personnel ignore les comptes désactivés");

    noter(
      soucis.length === 0,
      "Rôles et désactivation",
      soucis.length === 0
        ? "est_admin adossée à la liste blanche, comptes désactivables, est_personnel les exclut."
        : soucis.join(" ; "),
    );
  }

  // 11 — supprimer un compte ne doit pas buter sur une invitation acceptée
  {
    const { rows } = await client.query(
      `select conname, pg_get_constraintdef(oid) as def
         from pg_constraint
        where conrelid = 'public.invitations_personnel'::regclass
          and contype = 'c'
          and pg_get_constraintdef(oid) ilike '%compte_id%'`,
    );

    const soucis = [];
    if (rows.length === 0) {
      soucis.push("aucune contrainte ne relie compte_id à acceptee_le");
    } else {
      for (const r of rows) {
        // Une contrainte symétrique `(acceptee_le is null) = (compte_id is
        // null)` fait échouer la suppression du compte : la clé étrangère met
        // compte_id à null, et la ligne acceptée devient invalide (§13).
        const plat = r.def.replace(/[\s()]/g, "").toUpperCase();
        if (plat.includes("ACCEPTEE_LEISNULL=COMPTE_IDISNULL")) {
          soucis.push(
            `${r.conname} est symétrique : supprimer un compte de professeur échouera`,
          );
        }
      }
    }

    noter(
      soucis.length === 0,
      "Suppression d'un compte invité",
      soucis.length === 0
        ? "Une invitation acceptée survit à la suppression de son compte."
        : soucis.join(" ; "),
    );
  }

  await client.end();

  const echecs = resultats.filter((r) => !r.ok);
  console.log("");
  for (const r of resultats) {
    console.log(`${r.ok ? "  OK  " : " ECHEC"} ${r.titre}`);
    console.log(`       ${r.detail}`);
  }
  console.log("");
  console.log(
    echecs.length === 0
      ? `${resultats.length} contrôles au vert.`
      : `${echecs.length} contrôle(s) en échec sur ${resultats.length}.`,
  );
  process.exit(echecs.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`Contrôle impossible : ${e.message}`);
  process.exit(2);
});
