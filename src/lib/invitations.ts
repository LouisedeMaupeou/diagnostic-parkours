import "server-only";

import { createHash, createHmac, randomUUID } from "node:crypto";

import { createAdminClient } from "@/lib/supabase/admin.ts";
import { messageInvitation, messageRelance, envoyer } from "@/lib/emails.ts";
import { matiere as trouverMatiere, niveau as trouverNiveau } from "@/lib/referentiel.ts";
import { urlSite } from "@/lib/site.ts";

/**
 * Invitations et campagnes (specs §8, §11.1).
 *
 * ## Comment le jeton d'un lien est fabriqué
 *
 * Le jeton n'est **pas** tiré au hasard puis stocké : il est **dérivé** de
 * l'identifiant de l'invitation par un HMAC, avec une clé qui ne vit que dans
 * l'environnement du serveur.
 *
 *     jeton = HMAC-SHA256(CLE_JETONS, invitation_id)
 *
 * La base ne conserve que l'empreinte du jeton, pour la recherche (§8.2) : un
 * dump de la base ne donne donc ni le jeton, ni le moyen de le recalculer.
 *
 * Ce détour résout un problème que le tirage au hasard ne sait pas résoudre :
 * **relancer une famille sans casser son premier lien**. Avec un jeton tiré
 * puis haché, on ne peut plus le reproduire ; il faudrait en générer un
 * nouveau, et le lien déjà reçu mourrait dans la boîte mail d'un parent qui
 * s'y fierait. Ici, la relance renvoie exactement le même lien.
 */

const CLE_DEV = "cle-de-developpement-a-ne-jamais-utiliser-en-production";

function cleJetons(): string {
  const cle = process.env.CLE_JETONS?.trim();
  if (cle) return cle;
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("CLE_JETONS absente : les liens de diagnostic seraient devinables.");
  }
  return CLE_DEV;
}

/** Le jeton public d'une invitation, reproductible à volonté. */
export function jetonPour(invitationId: string): string {
  return createHmac("sha256", cleJetons()).update(invitationId).digest("hex");
}

/** L'empreinte stockée en base, qui sert de clé de recherche. */
const empreinte = (jeton: string) =>
  createHash("sha256").update(jeton).digest("hex");

export const lienDiagnostic = (jeton: string) => `${urlSite()}/d/${jeton}`;

/** Délai pour commencer un diagnostic après l'envoi de l'invitation (§8.6). */
const JOURS_VALIDITE = 60;

export type Destinataire = {
  email: string;
  nomDestinataire?: string | null;
  elevePrenom?: string | null;
  eleveNom?: string | null;
  matiere: string;
  niveau: string;
};

export type ResultatDestinataire = {
  email: string;
  ok: boolean;
  motif?: string;
  lien?: string;
  simule?: boolean;
};

export async function creerCampagne(
  libelle: string,
  creePar?: string | null,
): Promise<string> {
  const { data, error } = await createAdminClient()
    .from("campagnes")
    .insert({ libelle, cree_par: creePar ?? null })
    .select("id")
    .single();
  if (error) throw new Error(`création de la campagne : ${error.message}`);
  return data.id;
}

/**
 * Crée les invitations d'une campagne et envoie les emails.
 *
 * L'envoi suit immédiatement la création, destinataire par destinataire : une
 * invitation en base que personne n'a reçue ne sert à rien, et le lien n'est
 * reproductible que parce qu'il est dérivé (voir en tête de fichier) — on peut
 * donc réessayer plus tard sans rien perdre.
 */
export async function inviter(
  campagneId: string,
  destinataires: readonly Destinataire[],
): Promise<ResultatDestinataire[]> {
  const db = createAdminClient();
  const resultats: ResultatDestinataire[] = [];

  // Les diagnostics réellement jouables, pour ne pas inviter vers une page
  // close (§4.4).
  const { data: jouables } = await db
    .from("diagnostics_jouables")
    .select("matiere, niveau, duree_indicative_min");
  const disponible = new Map(
    (jouables ?? []).map((d) => [`${d.matiere}/${d.niveau}`, d.duree_indicative_min]),
  );

  for (const d of destinataires) {
    const email = d.email.trim().toLowerCase();
    const cle = `${d.matiere}/${d.niveau}`;
    const duree = disponible.get(cle);

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      resultats.push({ email, ok: false, motif: "adresse invalide" });
      continue;
    }
    if (duree === undefined) {
      resultats.push({
        email,
        ok: false,
        motif: `diagnostic ${cle} non disponible`,
      });
      continue;
    }

    const invitationId = randomUUID();
    const jeton = jetonPour(invitationId);
    const expire = new Date(Date.now() + JOURS_VALIDITE * 86400_000);

    const { error } = await db.from("invitations").insert({
      id: invitationId,
      campagne_id: campagneId,
      email,
      nom_destinataire: d.nomDestinataire ?? null,
      eleve_prenom: d.elevePrenom ?? null,
      eleve_nom: d.eleveNom ?? null,
      matiere: d.matiere,
      niveau: d.niveau,
      jeton_hache: empreinte(jeton),
      expire_le: expire.toISOString(),
    });

    if (error) {
      resultats.push({ email, ok: false, motif: error.message });
      continue;
    }

    const envoi = await envoyer(
      messageInvitation({
        destinataire: email,
        nomDestinataire: d.nomDestinataire,
        elevePrenom: d.elevePrenom,
        matiereLibelle: trouverMatiere(d.matiere)?.libelle ?? d.matiere,
        niveauLibelle: trouverNiveau(d.niveau)?.libelleLong ?? d.niveau,
        dureeMin: duree,
        url: lienDiagnostic(jeton),
      }),
    );

    if (!envoi.ok) {
      resultats.push({ email, ok: false, motif: envoi.erreur, lien: lienDiagnostic(jeton) });
      continue;
    }

    await db
      .from("invitations")
      .update({ envoye_le: new Date().toISOString() })
      .eq("id", invitationId);

    resultats.push({
      email,
      ok: true,
      lien: lienDiagnostic(jeton),
      simule: envoi.simule,
    });
  }

  return resultats;
}

/**
 * Relance les invitations d'une campagne dont le diagnostic n'a pas été
 * commencé (§11.1). Le lien envoyé est **le même** que celui de l'invitation.
 */
export async function relancer(campagneId: string): Promise<ResultatDestinataire[]> {
  const db = createAdminClient();

  const { data: invitations } = await db
    .from("invitations")
    .select("id, email, nom_destinataire, eleve_prenom, matiere, niveau, nb_relances, envoye_le")
    .eq("campagne_id", campagneId)
    .not("envoye_le", "is", null);

  const { data: passations } = await db
    .from("passations")
    .select("invitation_id")
    .not("invitation_id", "is", null);
  const commencees = new Set((passations ?? []).map((p) => p.invitation_id));

  const { data: jouables } = await db
    .from("diagnostics_jouables")
    .select("matiere, niveau, duree_indicative_min");
  const duree = new Map(
    (jouables ?? []).map((d) => [`${d.matiere}/${d.niveau}`, d.duree_indicative_min]),
  );

  const resultats: ResultatDestinataire[] = [];

  for (const inv of invitations ?? []) {
    if (commencees.has(inv.id)) continue; // déjà commencé : pas de relance
    // Une seule relance, comme l'annonce le message lui-même (§11.1).
    if ((inv.nb_relances ?? 0) >= 1) continue;

    const envoi = await envoyer(
      messageRelance({
        destinataire: inv.email,
        nomDestinataire: inv.nom_destinataire,
        elevePrenom: inv.eleve_prenom,
        matiereLibelle: trouverMatiere(inv.matiere)?.libelle ?? inv.matiere,
        niveauLibelle: trouverNiveau(inv.niveau)?.libelleLong ?? inv.niveau,
        dureeMin: duree.get(`${inv.matiere}/${inv.niveau}`) ?? 30,
        url: lienDiagnostic(jetonPour(inv.id)),
      }),
    );

    if (!envoi.ok) {
      resultats.push({ email: inv.email, ok: false, motif: envoi.erreur });
      continue;
    }

    await db
      .from("invitations")
      .update({
        nb_relances: (inv.nb_relances ?? 0) + 1,
        derniere_relance_le: new Date().toISOString(),
      })
      .eq("id", inv.id);

    resultats.push({ email: inv.email, ok: true, simule: envoi.simule });
  }

  return resultats;
}

export type ResumeCampagne = {
  id: string;
  libelle: string;
  creeLe: string;
  invitations: number;
  envoyees: number;
  commencees: number;
  soumises: number;
  relancees: number;
};

/** Le suivi d'une campagne, destinataire par destinataire agrégé (§11.1). */
export async function resumeCampagnes(): Promise<ResumeCampagne[]> {
  const db = createAdminClient();

  const { data: campagnes } = await db
    .from("campagnes")
    .select("id, libelle, cree_le")
    .order("cree_le", { ascending: false });

  const { data: invitations } = await db
    .from("invitations")
    .select("id, campagne_id, envoye_le, nb_relances");

  const { data: passations } = await db
    .from("passations")
    .select("invitation_id, statut")
    .not("invitation_id", "is", null);

  const etatParInvitation = new Map(
    (passations ?? []).map((p) => [p.invitation_id as string, p.statut]),
  );

  return (campagnes ?? []).map((c) => {
    const siennes = (invitations ?? []).filter((i) => i.campagne_id === c.id);
    return {
      id: c.id,
      libelle: c.libelle,
      creeLe: c.cree_le,
      invitations: siennes.length,
      envoyees: siennes.filter((i) => i.envoye_le).length,
      commencees: siennes.filter((i) => etatParInvitation.has(i.id)).length,
      soumises: siennes.filter((i) => etatParInvitation.get(i.id) === "soumise")
        .length,
      relancees: siennes.filter((i) => (i.nb_relances ?? 0) > 0).length,
    };
  });
}

export type InvitationResolue = {
  invitationId: string;
  email: string;
  nomDestinataire: string | null;
  elevePrenom: string | null;
  eleveNom: string | null;
  matiere: string;
  niveau: string;
  expireLe: string | null;
  /** La passation née de ce lien, s'il y en a déjà une (§8.5). */
  passation: { id: string; statut: "en_cours" | "soumise" | "abandonnee" } | null;
};

export type EtatLien =
  | { etat: "inconnu" }
  | { etat: "expire"; invitation: InvitationResolue }
  | { etat: "ouvert"; invitation: InvitationResolue };

/**
 * Résout un jeton de lien.
 *
 * Une invitation expirée n'est pas traitée comme inconnue : la famille doit
 * lire « ce lien n'est plus valable, écrivez-nous » et non une page
 * introuvable (§8.6). En revanche, un jeton qui ne correspond à rien reste
 * « inconnu » — préciser qu'une invitation existe mais que le jeton est faux
 * renseignerait celui qui en essaie.
 */
export async function resoudreJeton(jeton: string): Promise<EtatLien> {
  if (!/^[0-9a-f]{64}$/.test(jeton)) return { etat: "inconnu" };

  const db = createAdminClient();
  const { data } = await db
    .from("invitations")
    .select(
      "id, email, nom_destinataire, eleve_prenom, eleve_nom, matiere, niveau, expire_le",
    )
    .eq("jeton_hache", empreinte(jeton))
    .maybeSingle();

  if (!data) return { etat: "inconnu" };

  const { data: passation } = await db
    .from("passations")
    .select("id, statut")
    .eq("invitation_id", data.id)
    .maybeSingle();

  const invitation: InvitationResolue = {
    invitationId: data.id,
    email: data.email,
    nomDestinataire: data.nom_destinataire,
    elevePrenom: data.eleve_prenom,
    eleveNom: data.eleve_nom,
    matiere: data.matiere,
    niveau: data.niveau,
    expireLe: data.expire_le,
    passation: passation ?? null,
  };

  // L'expiration ne porte que sur le *démarrage* : un diagnostic déjà soumis
  // reste consultable (§8.6).
  const perime =
    invitation.passation === null &&
    invitation.expireLe !== null &&
    new Date(invitation.expireLe).getTime() < Date.now();

  return perime ? { etat: "expire", invitation } : { etat: "ouvert", invitation };
}

/** Crée la passation née d'un lien d'invitation (§8.4). */
export async function demarrerDepuisLien(
  invitation: InvitationResolue,
  identite: { elevePrenom: string; eleveNom: string },
  jetonNavigateurHache: string,
): Promise<string> {
  const db = createAdminClient();

  const { data: diagnostic } = await db
    .from("diagnostics_jouables")
    .select("id")
    .eq("matiere", invitation.matiere)
    .eq("niveau", invitation.niveau)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!diagnostic) throw new Error("Ce diagnostic n'est pas disponible.");

  const { data, error } = await db
    .from("passations")
    .insert({
      diagnostic_id: diagnostic.id,
      origine: "lien",
      invitation_id: invitation.invitationId,
      eleve_prenom: identite.elevePrenom.trim(),
      eleve_nom: identite.eleveNom.trim(),
      jeton_navigateur: jetonNavigateurHache,
    })
    .select("id")
    .single();

  if (error) throw new Error(`démarrage : ${error.message}`);
  return data.id;
}
