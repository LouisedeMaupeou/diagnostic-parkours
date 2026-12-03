/**
 * Attribue un rôle à un compte existant (specs §10, §11.4, §12).
 *
 *   node --env-file=.env.local scripts/definir-role.mjs prof@parkours.fr professeur
 *   node --env-file=.env.local scripts/definir-role.mjs stages@parkours.fr admin
 *   node --env-file=.env.local scripts/definir-role.mjs prof@parkours.fr famille
 *
 * Avec `--creer`, le compte est créé s'il n'existe pas ; le mot de passe est
 * tiré au hasard et affiché une seule fois, à transmettre à son titulaire qui
 * le changera.
 *
 * Avec `--mot-de-passe`, un nouveau mot de passe provisoire est tiré pour un
 * compte qui existe déjà. Un mot de passe affiché une seule fois est un mot de
 * passe qu'on perd : sans cette option, le compte deviendrait inutilisable et
 * il faudrait en créer un autre, en laissant le premier traîner.
 *
 * Pourquoi un script et pas un écran : le rôle est le seul privilège du
 * service, et `profils.role` n'est modifiable par aucun utilisateur — le
 * privilège d'`update` sur `profils` est accordé colonne par colonne et
 * exclut `role` (§12). Il faut donc la clé de service, qui ne doit jamais
 * atteindre un navigateur. L'étape 8 livrera l'écran d'administration des
 * comptes professeurs (§11.4) ; il appellera du code serveur qui fait
 * exactement ce que fait ce script.
 *
 * Garde-fou : le rôle `admin` n'est accordé qu'à une adresse inscrite dans
 * `administrateurs_autorises` (§11). La liste blanche est en base, pas dans ce
 * fichier : une faute de frappe ici ne doit pas pouvoir créer un
 * administrateur.
 */

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ROLES = ["famille", "professeur", "admin"];

function usage(message) {
  console.error(`\n  ${message}\n`);
  console.error("  Usage :");
  console.error(
    "    node --env-file=.env.local scripts/definir-role.mjs <email> <role> [--creer] [--mot-de-passe]\n",
  );
  console.error(`  Rôles : ${ROLES.join(", ")}\n`);
  process.exit(1);
}

async function main() {
  const arguments_ = process.argv.slice(2);
  const creer = arguments_.includes("--creer");
  const renouveler = arguments_.includes("--mot-de-passe");
  const [email, role] = arguments_.filter((a) => !a.startsWith("--"));

  if (!email || !role) usage("Adresse email et rôle attendus.");
  if (!ROLES.includes(role)) usage(`Rôle inconnu : « ${role} ».`);

  const adresse = email.trim().toLowerCase();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    usage(
      "NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requises " +
        "(node --env-file=.env.local …).",
    );
  }

  const db = createClient(url, cle, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // --- liste blanche des administrateurs
  if (role === "admin") {
    const { data: autorise, error } = await db
      .from("administrateurs_autorises")
      .select("email")
      .eq("email", adresse)
      .maybeSingle();

    if (error) throw new Error(`Liste blanche : ${error.message}`);
    if (!autorise) {
      console.error(
        `\n  ✗ ${adresse} n'est pas dans administrateurs_autorises.\n` +
          `    Ajoutez l'adresse à la table d'abord — c'est elle qui fait foi (§11).\n`,
      );
      process.exit(1);
    }
  }

  // --- le compte
  let utilisateur = await trouverParEmail(db, adresse);
  let motDePasseTire = null;

  if (!utilisateur) {
    if (!creer) {
      console.error(
        `\n  ✗ Aucun compte pour ${adresse}.\n` +
          `    Ajoutez --creer pour le créer, ou faites-le inscrire d'abord.\n`,
      );
      process.exit(1);
    }

    motDePasseTire = tirerMotDePasse();
    const { data, error } = await db.auth.admin.createUser({
      email: adresse,
      password: motDePasseTire,
      email_confirm: true,
    });
    if (error) throw new Error(`Création du compte : ${error.message}`);
    utilisateur = data.user;
  } else if (renouveler) {
    motDePasseTire = tirerMotDePasse();
    const { error } = await db.auth.admin.updateUserById(utilisateur.id, {
      password: motDePasseTire,
    });
    if (error) throw new Error(`Nouveau mot de passe : ${error.message}`);
  }

  // --- le rôle, dans `profils`
  const { error } = await db
    .from("profils")
    .upsert({ user_id: utilisateur.id, role }, { onConflict: "user_id" });
  if (error) throw new Error(`Profil : ${error.message}`);

  console.log(`\n  ✓ ${adresse} est désormais « ${role} ».`);
  if (motDePasseTire) {
    console.log(`\n  Mot de passe provisoire : ${motDePasseTire}`);
    console.log(
      "  À transmettre à son titulaire, qui le changera. Il ne sera plus affiché.",
    );
  } else {
    // Sans cette ligne, on se demande pourquoi aucun mot de passe n'apparaît,
    // et on finit par créer un second compte en laissant traîner le premier.
    console.log(
      "\n  Le compte existait déjà : son mot de passe est inchangé.\n" +
        "  Pour en tirer un nouveau, relancez avec --mot-de-passe.",
    );
  }
  console.log(
    role === "famille"
      ? "\n  Le compte retrouve l'espace famille /mes-diagnostics.\n"
      : "\n  Connexion sur /connexion, puis recherche d'un élève sur /professeur.\n",
  );
}

/**
 * 24 octets en base64url : assez long pour qu'il ne se devine pas, assez
 * court pour se transmettre de vive voix si besoin.
 */
function tirerMotDePasse() {
  return randomBytes(24).toString("base64url");
}

/**
 * Cherche un compte par son adresse. L'API d'administration ne propose pas de
 * lecture par email : on pagine, et on s'arrête dès qu'on a trouvé.
 */
async function trouverParEmail(db, adresse) {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw new Error(`Lecture des comptes : ${error.message}`);

    const trouve = (data.users ?? []).find(
      (u) => u.email?.toLowerCase() === adresse,
    );
    if (trouve) return trouve;
    if ((data.users ?? []).length < 200) return null;
  }
  return null;
}

main().catch((erreur) => {
  console.error(`\n  ✗ ${erreur.message}\n`);
  process.exit(1);
});
