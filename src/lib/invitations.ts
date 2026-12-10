import "server-only";

import { randomUUID } from "node:crypto";

import { empreinte, jetonBienForme, jetonHmac } from "@/lib/jetons.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";
import { schemaPasEncoreMigre } from "@/lib/supabase/schema.ts";
import type { EtatInvitation } from "@/lib/etats.ts";
import { messageInvitation, messageRelance, envoyer } from "@/lib/emails.ts";
import { matiere as trouverMatiere, niveau as trouverNiveau } from "@/lib/referentiel.ts";
import { urlSite } from "@/lib/site.ts";

/**
 * Invitations et campagnes (specs §8, §11.1).
 *
 * Le jeton d'un lien est **dérivé** de l'identifiant de l'invitation, et la
 * base n'en garde que l'empreinte : le procédé et ses raisons sont exposés
 * dans `src/lib/jetons.ts`, que partagent les invitations de familles et
 * celles du personnel. Ce qui compte ici : **relancer une famille ne casse
 * pas son premier lien**, puisque le même jeton se recalcule à volonté.
 */

/** Le jeton public d'une invitation, reproductible à volonté. */
export const jetonPour = (invitationId: string): string =>
  jetonHmac(invitationId);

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
export type LigneRejetee = {
  /** Numéro de ligne dans le fichier déposé, pour que l'admin la retrouve. */
  ligne: number;
  email: string;
  motif: string;
};

export type Simulation = {
  valides: (Destinataire & { ligne: number; dureeMin: number })[];
  rejetees: LigneRejetee[];
};

/**
 * Contrôle une liste de destinataires **sans rien écrire ni envoyer** (§11.2).
 *
 * C'est la fonction que l'import xlsx montre en simulation avant d'écrire, et
 * c'est la même qu'`inviter()` applique au moment d'écrire : un import qui
 * validerait autrement que l'envoi serait un mensonge poli, et on découvrirait
 * les refus après coup, une fois les emails partis.
 *
 * Quatre motifs de rejet, ceux du §11.2 :
 *  - adresse invalide ;
 *  - niveau ou matière inconnus ;
 *  - diagnostic non disponible — publié et sans question en relecture (§4.4) ;
 *  - doublon, dans le fichier lui-même ou avec une invitation déjà envoyée et
 *    toujours valable pour le même diagnostic.
 */
export async function validerDestinataires(
  destinataires: readonly Destinataire[],
): Promise<Simulation> {
  const db = createAdminClient();

  const { data: jouables } = await db
    .from("diagnostics_jouables")
    .select("matiere, niveau, duree_indicative_min");
  const disponible = new Map(
    (jouables ?? []).map((d) => [
      `${d.matiere}/${d.niveau}`,
      d.duree_indicative_min,
    ]),
  );

  // Les invitations déjà en vie : même adresse, même diagnostic, pas expirée.
  // Réinviter une famille qui a déjà son lien lui en donne un second et la
  // laisse se demander lequel compte.
  const { data: existantes } = await db
    .from("invitations")
    .select("email, matiere, niveau, expire_le");
  const dejaInvitees = new Set(
    (existantes ?? [])
      .filter(
        (i) =>
          !i.expire_le || new Date(i.expire_le).getTime() > Date.now(),
      )
      .map((i) => `${i.email}|${i.matiere}/${i.niveau}`),
  );

  const valides: Simulation["valides"] = [];
  const rejetees: LigneRejetee[] = [];
  const vuesDansLeFichier = new Set<string>();

  destinataires.forEach((d, index) => {
    const ligne = index + 1;
    const email = d.email.trim().toLowerCase();
    const cle = `${d.matiere}/${d.niveau}`;
    const identite = `${email}|${cle}`;

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      rejetees.push({ ligne, email: d.email, motif: "adresse invalide" });
      return;
    }
    if (!trouverMatiere(d.matiere)) {
      rejetees.push({ ligne, email, motif: `matière inconnue : « ${d.matiere} »` });
      return;
    }
    if (!trouverNiveau(d.niveau)) {
      rejetees.push({ ligne, email, motif: `niveau inconnu : « ${d.niveau} »` });
      return;
    }

    const duree = disponible.get(cle);
    if (duree === undefined) {
      rejetees.push({ ligne, email, motif: `diagnostic ${cle} non disponible` });
      return;
    }
    if (vuesDansLeFichier.has(identite)) {
      rejetees.push({ ligne, email, motif: "doublon dans le fichier" });
      return;
    }
    if (dejaInvitees.has(identite)) {
      rejetees.push({
        ligne,
        email,
        motif: "déjà invitée pour ce diagnostic, lien encore valable",
      });
      return;
    }

    vuesDansLeFichier.add(identite);
    valides.push({ ...d, email, ligne, dureeMin: duree });
  });

  return { valides, rejetees };
}

export async function inviter(
  campagneId: string,
  destinataires: readonly Destinataire[],
): Promise<ResultatDestinataire[]> {
  const db = createAdminClient();
  const resultats: ResultatDestinataire[] = [];

  const { valides, rejetees } = await validerDestinataires(destinataires);
  for (const r of rejetees) {
    resultats.push({ email: r.email, ok: false, motif: r.motif });
  }

  for (const d of valides) {
    const email = d.email;
    const duree = d.dureeMin;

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

export type LigneSuivi = {
  invitationId: string;
  campagne: string;
  email: string;
  nomDestinataire: string | null;
  elevePrenom: string | null;
  eleveNom: string | null;
  matiere: string;
  niveau: string;
  lien: string;
  etat: EtatInvitation;
  envoyeLe: string | null;
  relanceLe: string | null;
  commenceeLe: string | null;
  soumiseLe: string | null;
  score: number | null;
  scoreMax: number | null;
  passationId: string | null;
  /**
   * Les priorités en clair, pour préparer un rendez-vous (§11.3) : les
   * chantiers à travailler avec leur taux (§7.3), ou les cinq objectifs d'un
   * bilan d'avant les chantiers.
   */
  objectifs: string[];
};

/**
 * Le suivi destinataire par destinataire (§11.1, §11.3), pour une campagne ou
 * pour toutes.
 *
 * Le **lien** y figure, reconstruit à la volée : il est dérivé de
 * l'identifiant de l'invitation, et la base n'en garde que l'empreinte (§8.2).
 * C'est ce qui permet de le remettre à une famille qui a perdu son email sans
 * invalider celui qu'elle avait reçu.
 */
export async function suivi(campagneId?: string): Promise<LigneSuivi[]> {
  const db = createAdminClient();

  const { data: campagnes } = await db
    .from("campagnes")
    .select("id, libelle");
  const libelleCampagne = new Map(
    (campagnes ?? []).map((c) => [c.id, c.libelle]),
  );

  let requete = db
    .from("invitations")
    .select(
      "id, campagne_id, email, nom_destinataire, eleve_prenom, eleve_nom, matiere, niveau, envoye_le, derniere_relance_le, expire_le",
    )
    .order("cree_le", { ascending: false });
  if (campagneId) requete = requete.eq("campagne_id", campagneId);

  const { data: invitations, error } = await requete;
  if (error) {
    console.error(`[suivi] invitations : ${error.message}`);
    return [];
  }

  const ids = (invitations ?? []).map((i) => i.id);
  if (ids.length === 0) return [];

  const { data: passations } = await db
    .from("passations")
    .select(
      "id, invitation_id, statut, commencee_le, soumise_le, score, score_max",
    )
    .in("invitation_id", ids);
  const parInvitation = new Map(
    (passations ?? []).map((p) => [p.invitation_id as string, p]),
  );

  const { data: objectifs } = await db
    .from("objectifs")
    .select("passation_id, rang, intitule")
    .in(
      "passation_id",
      (passations ?? []).map((p) => p.id).length > 0
        ? (passations ?? []).map((p) => p.id)
        : ["00000000-0000-0000-0000-000000000000"],
    )
    .order("rang");
  const parPassation = new Map<string, string[]>();
  for (const o of objectifs ?? []) {
    const liste = parPassation.get(o.passation_id) ?? [];
    liste.push(o.intitule);
    parPassation.set(o.passation_id, liste);
  }

  const idsPassations = (passations ?? []).map((p) => p.id);
  if (idsPassations.length > 0) {
    const { data: priorites, error: erreurPriorites } = await db
      .from("resultats_chantiers")
      .select("passation_id, rang, points, points_max, chantiers(libelle)")
      .in("passation_id", idsPassations)
      .eq("statut", "priorite")
      .order("rang");
    if (erreurPriorites && !schemaPasEncoreMigre(erreurPriorites)) {
      throw new Error(`priorités par chantier : ${erreurPriorites.message}`);
    }
    for (const r of priorites ?? []) {
      const ch = r.chantiers as unknown as { libelle: string };
      const taux = Math.round((Number(r.points) / Number(r.points_max)) * 100);
      const liste = parPassation.get(r.passation_id) ?? [];
      liste.push(`${ch.libelle} (${taux} %)`);
      parPassation.set(r.passation_id, liste);
    }
  }

  return (invitations ?? []).map((i) => {
    const p = parInvitation.get(i.id);
    const expiree =
      !p && i.expire_le && new Date(i.expire_le).getTime() < Date.now();

    const etat: EtatInvitation = p
      ? p.statut === "soumise"
        ? "soumise"
        : "commencee"
      : expiree
        ? "expiree"
        : i.envoye_le
          ? "envoyee"
          : "creee";

    return {
      invitationId: i.id,
      campagne: libelleCampagne.get(i.campagne_id ?? "") ?? "—",
      email: i.email,
      nomDestinataire: i.nom_destinataire,
      elevePrenom: i.eleve_prenom,
      eleveNom: i.eleve_nom,
      matiere: i.matiere,
      niveau: i.niveau,
      lien: lienDiagnostic(jetonPour(i.id)),
      etat,
      envoyeLe: i.envoye_le,
      relanceLe: i.derniere_relance_le,
      commenceeLe: p?.commencee_le ?? null,
      soumiseLe: p?.soumise_le ?? null,
      score: p?.score === null || p?.score === undefined ? null : Number(p.score),
      scoreMax:
        p?.score_max === null || p?.score_max === undefined
          ? null
          : Number(p.score_max),
      passationId: p?.id ?? null,
      objectifs: p ? (parPassation.get(p.id) ?? []) : [],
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
  if (!jetonBienForme(jeton)) return { etat: "inconnu" };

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
