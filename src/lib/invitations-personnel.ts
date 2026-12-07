import "server-only";

import { randomUUID } from "node:crypto";

import { estAdmin } from "@/lib/acces.ts";
import type { EtatInvitationPersonnel } from "@/lib/etats.ts";
import { utilisateurCourant } from "@/lib/comptes.ts";
import { envoyer, messageInvitationProfesseur } from "@/lib/emails.ts";
import { empreinte, jetonBienForme, jetonHmac } from "@/lib/jetons.ts";
import {
  trierDestinataires,
  type DestinatairePersonnel,
  type EtatConnu,
  type RejetPersonnel,
  type SimulationPersonnel,
  type ValidePersonnel,
} from "@/lib/tri-personnel.ts";
import { urlSite } from "@/lib/site.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";

/**
 * Invitations du personnel (specs §10, §11.4).
 *
 * L'administrateur dépose une liste de professeurs ; chacun reçoit un lien et
 * **choisit lui-même son mot de passe**. Aucun mot de passe ne circule donc
 * par email ni par message, à la différence des comptes créés à la main
 * (§11.4), dont le mot de passe provisoire devait se transmettre de vive voix.
 *
 * Le jeton suit le même procédé que les liens de familles — dérivé de
 * l'identifiant, seule l'empreinte stockée (`src/lib/jetons.ts`) — avec un
 * **domaine distinct** : un jeton de diagnostic ne vaut jamais pour une
 * inscription, et réciproquement.
 *
 * ## Ce qu'une invitation ouvre
 *
 * Un compte professeur lit **toutes** les passations, pas seulement celles de
 * ses élèves (§10) : c'est le modèle d'accès arrêté par les specs, et chaque
 * consultation est journalisée. Inviter large revient donc à ouvrir large.
 * D'où les trois bornes posées ici : validité courte, une seule invitation
 * vivante par adresse, et révocation possible à tout moment.
 */

export {
  trierDestinataires,
  type DestinatairePersonnel,
  type EtatConnu,
  type RejetPersonnel,
  type SimulationPersonnel,
  type ValidePersonnel,
};

const REFUS = "Accès refusé.";

/** Validité d'une invitation de professeur, plus courte que celle d'une famille. */
export const JOURS_VALIDITE_PERSONNEL = 14;

/** Le jeton d'une invitation du personnel — domaine séparé des diagnostics. */
export const jetonPersonnelPour = (invitationId: string): string =>
  jetonHmac(`personnel:${invitationId}`);

export const lienInscription = (jeton: string) =>
  `${urlSite()}/professeur/inscription?jeton=${jeton}`;


/** Les comptes connus, par adresse. Pagine : `listUsers` plafonne par page. */
async function comptesParEmail(): Promise<EtatConnu["comptes"]> {
  const db = createAdminClient();

  const roles = new Map<string, { role: "famille" | "professeur" | "admin"; desactive: boolean }>();
  const { data: profils } = await db
    .from("profils")
    .select("user_id, role, desactive_le");
  const parUtilisateur = new Map(
    (profils ?? []).map((p) => [
      p.user_id as string,
      { role: p.role as "famille" | "professeur" | "admin", desactive: Boolean(p.desactive_le) },
    ]),
  );

  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      console.error(`[personnel] lecture des comptes : ${error.message}`);
      break;
    }
    for (const u of data.users) {
      if (!u.email) continue;
      roles.set(
        u.email.toLowerCase(),
        parUtilisateur.get(u.id) ?? { role: "famille", desactive: false },
      );
    }
    if (data.users.length < 200) break;
  }

  return roles;
}

async function etatConnu(): Promise<EtatConnu> {
  const db = createAdminClient();

  const { data: invitations, error } = await db
    .from("invitations_personnel")
    .select("id, email, expire_le, acceptee_le, revoquee_le")
    .order("cree_le", { ascending: false });

  if (error) console.error(`[personnel] invitations existantes : ${error.message}`);

  const vivantes = new Map<string, { id: string; expireLe: string }>();
  for (const i of invitations ?? []) {
    if (i.acceptee_le || i.revoquee_le) continue;
    if (!vivantes.has(i.email)) {
      vivantes.set(i.email, { id: i.id, expireLe: i.expire_le });
    }
  }

  return { comptes: await comptesParEmail(), invitations: vivantes };
}

/** Contrôle une liste **sans rien écrire ni envoyer** (§11.2). */
export async function validerPersonnel(
  lignes: readonly DestinatairePersonnel[],
): Promise<SimulationPersonnel> {
  if (!(await estAdmin())) return { valides: [], rejetees: [] };
  return trierDestinataires(lignes, await etatConnu());
}

export type ResultatInvitation = {
  email: string;
  ok: boolean;
  motif?: string;
  lien?: string;
  simule?: boolean;
};

/**
 * Écrit les invitations et envoie les emails.
 *
 * La liste est **revalidée** ici : entre la simulation et la confirmation, un
 * professeur a pu créer son compte par un autre lien, ou un administrateur
 * désactiver le sien. Ce que l'écran a montré il y a deux minutes n'est pas
 * une autorisation d'écrire maintenant.
 */
export async function inviterPersonnel(
  lignes: readonly DestinatairePersonnel[],
): Promise<ResultatInvitation[]> {
  if (!(await estAdmin())) return [{ email: "", ok: false, motif: REFUS }];

  const db = createAdminClient();
  const moi = await utilisateurCourant();
  const { valides, rejetees } = trierDestinataires(lignes, await etatConnu());

  const resultats: ResultatInvitation[] = rejetees.map((r) => ({
    email: r.email,
    ok: false,
    motif: r.motif,
  }));

  for (const v of valides) {
    const expire = new Date(
      Date.now() + JOURS_VALIDITE_PERSONNEL * 86400_000,
    ).toISOString();

    // Prolonger plutôt que créer : le jeton est dérivé de l'identifiant, donc
    // la même ligne rend le même lien. Une invitation expirée se renouvelle
    // ainsi sans laisser derrière elle une seconde ligne vivante.
    const id = v.prolongation ?? randomUUID();
    const jeton = jetonPersonnelPour(id);

    const commun = {
      email: v.email,
      prenom: v.prenom?.trim() || null,
      nom: v.nom?.trim() || null,
      etablissement: v.etablissement?.trim() || null,
      expire_le: expire,
      jeton_hache: empreinte(jeton),
    };

    const { error } = v.prolongation
      ? await db
          .from("invitations_personnel")
          .update({ ...commun, envoye_le: null, nb_relances: 0, derniere_relance_le: null })
          .eq("id", id)
      : await db
          .from("invitations_personnel")
          .insert({ id, ...commun, cree_par: moi?.id ?? null });

    if (error) {
      resultats.push({ email: v.email, ok: false, motif: error.message });
      continue;
    }

    const envoi = await envoyer(
      messageInvitationProfesseur({
        destinataire: v.email,
        prenom: v.prenom ?? null,
        url: lienInscription(jeton),
        jours: JOURS_VALIDITE_PERSONNEL,
        compteExistant: v.comptePrealable,
      }),
    );

    if (!envoi.ok) {
      resultats.push({
        email: v.email,
        ok: false,
        motif: envoi.erreur,
        lien: lienInscription(jeton),
      });
      continue;
    }

    await db
      .from("invitations_personnel")
      .update({ envoye_le: new Date().toISOString() })
      .eq("id", id);

    resultats.push({
      email: v.email,
      ok: true,
      lien: lienInscription(jeton),
      simule: envoi.simule,
    });
  }

  return resultats;
}

export type ResultatAction = { ok: true; message: string } | { ok: false; erreur: string };

/** Renvoie le **même** lien à qui n'a pas encore créé son compte. */
export async function relancerInvitation(id: string): Promise<ResultatAction> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const db = createAdminClient();
  const { data: inv } = await db
    .from("invitations_personnel")
    .select("id, email, prenom, expire_le, envoye_le, acceptee_le, revoquee_le, nb_relances")
    .eq("id", id)
    .maybeSingle();

  if (!inv) return { ok: false, erreur: "Invitation introuvable." };
  if (inv.acceptee_le) return { ok: false, erreur: "Le compte est déjà créé." };
  if (inv.revoquee_le) return { ok: false, erreur: "Cette invitation est révoquée." };

  // Une relance prolonge la validité : relancer un lien mort n'aurait d'autre
  // effet que d'envoyer la personne contre une page d'expiration.
  const expire = new Date(
    Date.now() + JOURS_VALIDITE_PERSONNEL * 86400_000,
  ).toISOString();

  const envoi = await envoyer(
    messageInvitationProfesseur({
      destinataire: inv.email,
      prenom: inv.prenom,
      url: lienInscription(jetonPersonnelPour(inv.id)),
      jours: JOURS_VALIDITE_PERSONNEL,
      relance: true,
    }),
  );

  if (!envoi.ok) return { ok: false, erreur: envoi.erreur };

  await db
    .from("invitations_personnel")
    .update({
      expire_le: expire,
      envoye_le: inv.envoye_le ?? new Date().toISOString(),
      nb_relances: (inv.nb_relances ?? 0) + 1,
      derniere_relance_le: new Date().toISOString(),
    })
    .eq("id", inv.id);

  return { ok: true, message: `Lien renvoyé à ${inv.email}.` };
}

/**
 * Révoque une invitation : le lien cesse de valoir quoi que ce soit.
 *
 * C'est le geste qui compte quand une liste est partie à la mauvaise adresse.
 * La ligne n'est pas supprimée — qui a été invité, par qui et quand reste
 * lisible, et un envoi qu'on efface est un envoi qu'on ne peut plus expliquer.
 */
export async function revoquerInvitation(id: string): Promise<ResultatAction> {
  if (!(await estAdmin())) return { ok: false, erreur: REFUS };

  const db = createAdminClient();
  const { data: inv } = await db
    .from("invitations_personnel")
    .select("email, acceptee_le, revoquee_le")
    .eq("id", id)
    .maybeSingle();

  if (!inv) return { ok: false, erreur: "Invitation introuvable." };
  if (inv.acceptee_le) {
    return {
      ok: false,
      erreur:
        "Le compte est déjà créé : révoquer le lien n'y changerait rien. Désactivez le compte depuis l'écran des comptes.",
    };
  }
  if (inv.revoquee_le) return { ok: true, message: "Déjà révoquée." };

  const { error } = await db
    .from("invitations_personnel")
    .update({ revoquee_le: new Date().toISOString() })
    .eq("id", id);

  if (error) return { ok: false, erreur: error.message };
  return { ok: true, message: `Invitation de ${inv.email} révoquée.` };
}

export type LigneSuiviPersonnel = {
  id: string;
  email: string;
  prenom: string | null;
  nom: string | null;
  etablissement: string | null;
  etat: EtatInvitationPersonnel;
  lien: string;
  creeLe: string;
  envoyeLe: string | null;
  relanceLe: string | null;
  expireLe: string;
  accepteeLe: string | null;
  nbRelances: number;
};

/** Le suivi des invitations, du plus récent au plus ancien. */
export async function suiviPersonnel(): Promise<LigneSuiviPersonnel[]> {
  if (!(await estAdmin())) return [];

  const { data, error } = await createAdminClient()
    .from("invitations_personnel")
    .select(
      "id, email, prenom, nom, etablissement, cree_le, envoye_le, expire_le, acceptee_le, revoquee_le, nb_relances, derniere_relance_le",
    )
    .order("cree_le", { ascending: false });

  if (error) {
    console.error(`[personnel] suivi : ${error.message}`);
    return [];
  }

  return (data ?? []).map((i) => {
    const etat: EtatInvitationPersonnel = i.acceptee_le
      ? "acceptee"
      : i.revoquee_le
        ? "revoquee"
        : new Date(i.expire_le).getTime() < Date.now()
          ? "expiree"
          : i.envoye_le
            ? "envoyee"
            : "creee";

    return {
      id: i.id,
      email: i.email,
      prenom: i.prenom,
      nom: i.nom,
      etablissement: i.etablissement,
      etat,
      lien: lienInscription(jetonPersonnelPour(i.id)),
      creeLe: i.cree_le,
      envoyeLe: i.envoye_le,
      relanceLe: i.derniere_relance_le,
      expireLe: i.expire_le,
      accepteeLe: i.acceptee_le,
      nbRelances: i.nb_relances ?? 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Côté invité : résoudre son lien, puis créer son compte
// ---------------------------------------------------------------------------

export type InvitationPersonnelResolue = {
  id: string;
  email: string;
  prenom: string | null;
  nom: string | null;
  etablissement: string | null;
};

export type EtatLienPersonnel =
  | { etat: "inconnu" }
  | { etat: "revoquee" }
  | { etat: "expiree"; invitation: InvitationPersonnelResolue }
  | { etat: "acceptee"; invitation: InvitationPersonnelResolue }
  /** Un compte porte déjà cette adresse : il sera promu, pas recréé. */
  | { etat: "a_promouvoir"; invitation: InvitationPersonnelResolue }
  | { etat: "ouverte"; invitation: InvitationPersonnelResolue };

/**
 * Résout un jeton d'invitation.
 *
 * Un jeton qui ne correspond à rien est « inconnu », sans plus de précision :
 * répondre « cette invitation existe mais votre jeton est faux » renseignerait
 * celui qui en essaie.
 */
export async function resoudreJetonPersonnel(
  jeton: string,
): Promise<EtatLienPersonnel> {
  if (!jetonBienForme(jeton)) return { etat: "inconnu" };

  const db = createAdminClient();
  const { data, error } = await db
    .from("invitations_personnel")
    .select("id, email, prenom, nom, etablissement, expire_le, acceptee_le, revoquee_le")
    .eq("jeton_hache", empreinte(jeton))
    .maybeSingle();

  // Sans ce journal, une migration oubliée se lirait exactement comme un jeton
  // faux : tous les professeurs verraient « ce lien n'est pas valable » et rien
  // ne le dirait côté serveur.
  if (error) console.error(`[personnel] résolution du jeton : ${error.message}`);
  if (!data) return { etat: "inconnu" };

  const invitation: InvitationPersonnelResolue = {
    id: data.id,
    email: data.email,
    prenom: data.prenom,
    nom: data.nom,
    etablissement: data.etablissement,
  };

  if (data.revoquee_le) return { etat: "revoquee" };
  if (data.acceptee_le) return { etat: "acceptee", invitation };
  if (new Date(data.expire_le).getTime() < Date.now()) {
    return { etat: "expiree", invitation };
  }

  const comptes = await comptesParEmail();
  return comptes.has(data.email)
    ? { etat: "a_promouvoir", invitation }
    : { etat: "ouverte", invitation };
}

export type ResultatInscription =
  | { ok: true; email: string }
  | { ok: false; erreur: string };

/**
 * Crée le compte professeur d'un invité.
 *
 * Le mot de passe est **choisi par son titulaire** et n'est connu de personne
 * d'autre : ni affiché dans un écran d'administration, ni expédié par email.
 * L'adresse, elle, vient de l'invitation et non du formulaire — la saisir
 * reviendrait à laisser choisir quel compte on crée.
 *
 * `email_confirm: true` : l'invitation est arrivée dans cette boîte, et c'est
 * l'avoir ouverte qui prouve la possession de l'adresse. Demander une seconde
 * confirmation par un second email n'ajouterait qu'un email.
 */
export async function accepterInvitation(
  jeton: string,
  identite: { prenom: string; nom: string; motDePasse: string },
): Promise<ResultatInscription> {
  const resolu = await resoudreJetonPersonnel(jeton);

  if (resolu.etat === "inconnu" || resolu.etat === "revoquee") {
    return { ok: false, erreur: "Ce lien n'est plus valable." };
  }
  if (resolu.etat === "expiree") {
    return {
      ok: false,
      erreur: "Ce lien a expiré. Demandez-en un nouveau à l'équipe Parkours.",
    };
  }
  if (resolu.etat === "acceptee") {
    return { ok: false, erreur: "Ce compte a déjà été créé. Connectez-vous." };
  }
  if (resolu.etat === "a_promouvoir") {
    return {
      ok: false,
      erreur:
        "Un compte existe déjà avec cette adresse : connectez-vous avec votre mot de passe habituel, puis réouvrez ce lien.",
    };
  }

  if (identite.motDePasse.length < 8) {
    return { ok: false, erreur: "Le mot de passe doit faire au moins 8 caractères." };
  }
  if (!identite.prenom.trim() || !identite.nom.trim()) {
    return { ok: false, erreur: "Renseignez votre prénom et votre nom." };
  }

  const db = createAdminClient();
  const { invitation } = resolu;

  const { data, error } = await db.auth.admin.createUser({
    email: invitation.email,
    password: identite.motDePasse,
    email_confirm: true,
  });

  if (error) {
    console.error(`[personnel] création refusée : ${error.message}`);
    return {
      ok: false,
      erreur:
        "La création du compte a échoué. Réessayez, ou écrivez à stages@parkours.fr.",
    };
  }

  const userId = data.user!.id;

  const { error: eProfil } = await db.from("profils").upsert(
    {
      user_id: userId,
      role: "professeur",
      parent_prenom: identite.prenom.trim(),
      parent_nom: identite.nom.trim(),
      desactive_le: null,
    },
    { onConflict: "user_id" },
  );

  if (eProfil) {
    console.error(`[personnel] profil : ${eProfil.message}`);
    return { ok: false, erreur: "Le compte est créé mais son rôle n'a pas pu être posé. Écrivez à stages@parkours.fr." };
  }

  await marquerAcceptee(invitation.id, userId, identite);

  return { ok: true, email: invitation.email };
}

/**
 * Donne l'accès professeur à un compte qui existe déjà.
 *
 * **La session est exigée.** Le lien seul ne suffit pas ici : promouvoir un
 * compte dont on ne détient pas le mot de passe n'apporterait rien à celui qui
 * intercepterait le lien, mais exiger la connexion coûte une page et retire
 * le sujet du débat. L'adresse connectée doit être celle de l'invitation.
 */
export async function promouvoirCompteExistant(
  jeton: string,
): Promise<ResultatInscription> {
  const resolu = await resoudreJetonPersonnel(jeton);

  if (resolu.etat !== "a_promouvoir") {
    return { ok: false, erreur: "Ce lien n'est plus valable." };
  }

  const moi = await utilisateurCourant();
  if (!moi) {
    return {
      ok: false,
      erreur: "Connectez-vous d'abord avec cette adresse, puis réouvrez ce lien.",
    };
  }
  if ((moi.email ?? "").toLowerCase() !== resolu.invitation.email) {
    return {
      ok: false,
      erreur: `Vous êtes connecté avec une autre adresse. Déconnectez-vous, puis connectez-vous avec ${resolu.invitation.email}.`,
    };
  }

  const db = createAdminClient();
  const { data: profil } = await db
    .from("profils")
    .select("role, desactive_le")
    .eq("user_id", moi.id)
    .maybeSingle();

  if (profil?.desactive_le) {
    return {
      ok: false,
      erreur: "Ce compte a été désactivé. Écrivez à l'équipe Parkours pour le rouvrir.",
    };
  }

  // Un administrateur reste administrateur : le rétrograder en professeur sur
  // une invitation mal adressée fermerait l'administration du service.
  if (profil?.role !== "admin") {
    const { error } = await db
      .from("profils")
      .update({ role: "professeur" })
      .eq("user_id", moi.id);
    if (error) return { ok: false, erreur: error.message };
  }

  await marquerAcceptee(resolu.invitation.id, moi.id, null);

  return { ok: true, email: resolu.invitation.email };
}

/**
 * Clôt l'invitation.
 *
 * Le nom saisi par l'intéressé écrase celui du fichier : c'est lui qui connaît
 * l'orthographe de son nom, et le suivi doit montrer qui a vraiment créé le
 * compte.
 */
async function marquerAcceptee(
  id: string,
  userId: string,
  identite: { prenom: string; nom: string } | null,
) {
  const { error } = await createAdminClient()
    .from("invitations_personnel")
    .update({
      acceptee_le: new Date().toISOString(),
      compte_id: userId,
      ...(identite
        ? { prenom: identite.prenom.trim(), nom: identite.nom.trim() }
        : {}),
    })
    .eq("id", id);

  if (error) console.error(`[personnel] clôture de l'invitation : ${error.message}`);
}
