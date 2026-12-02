"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  demarrerDepuisLien,
  resoudreJeton,
} from "@/lib/invitations.ts";
import {
  DUREE_COOKIE_PASSATION,
  fabriquerJetonNavigateur,
  nomCookie,
} from "@/lib/passation.ts";

export type EtatLienFormulaire = { erreur: string } | null;

async function poserCookie(passationId: string, jeton: string) {
  const magasin = await cookies();
  magasin.set(nomCookie(passationId), jeton, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: DUREE_COOKIE_PASSATION,
    path: "/",
  });
}

/**
 * Démarre le diagnostic depuis un lien d'invitation (§8.4).
 *
 * Le jeton du lien est revérifié ici : il voyage dans un champ caché, et un
 * champ caché n'est pas une preuve.
 */
export async function commencerDepuisLien(
  _etat: EtatLienFormulaire,
  donnees: FormData,
): Promise<EtatLienFormulaire> {
  const jetonLien = String(donnees.get("jeton") ?? "");
  const prenom = String(donnees.get("prenom") ?? "").trim();
  const nom = String(donnees.get("nom") ?? "").trim();

  if (prenom.length < 2 || nom.length < 2) {
    return { erreur: "Merci d'indiquer ton prénom et ton nom." };
  }
  if (prenom.length > 60 || nom.length > 60) {
    return { erreur: "Prénom ou nom trop long." };
  }

  const lien = await resoudreJeton(jetonLien);
  if (lien.etat !== "ouvert") {
    return { erreur: "Ce lien n'est plus valable." };
  }
  if (lien.invitation.passation) {
    // Quelqu'un a commencé entre-temps : on rejoint cette passation plutôt que
    // d'en créer une seconde, qu'aucun lien ne pourrait plus atteindre.
    const { jeton } = fabriquerJetonNavigateur();
    await poserCookie(lien.invitation.passation.id, jeton);
    redirect(`/passation/${lien.invitation.passation.id}`);
  }

  const { jeton, empreinte } = fabriquerJetonNavigateur();
  let passationId: string;
  try {
    passationId = await demarrerDepuisLien(
      lien.invitation,
      { elevePrenom: prenom, eleveNom: nom },
      empreinte,
    );
  } catch (e) {
    return { erreur: (e as Error).message };
  }

  await poserCookie(passationId, jeton);
  redirect(`/passation/${passationId}`);
}

/**
 * Reprend une passation déjà née de ce lien — ou en ouvre le bilan (§8.5).
 *
 * Le cookie est reposé à chaque fois : c'est ce qui permet à une famille de
 * retrouver son bilan depuis un autre appareil, en rouvrant simplement le
 * lien reçu par email.
 */
export async function reprendreDepuisLien(jetonLien: string) {
  const lien = await resoudreJeton(jetonLien);
  if (lien.etat === "inconnu" || !lien.invitation.passation) {
    redirect(`/d/${jetonLien}`);
  }

  const passation = lien.invitation.passation;
  const { jeton, empreinte } = fabriquerJetonNavigateur();

  // Le jeton de navigateur est remplacé : l'ancien appareil perd l'accès
  // direct, mais il peut le retrouver par le lien. Mieux vaut cela qu'un
  // second secret à conserver.
  const { createAdminClient } = await import("@/lib/supabase/admin.ts");
  await createAdminClient()
    .from("passations")
    .update({ jeton_navigateur: empreinte })
    .eq("id", passation.id);

  await poserCookie(passation.id, jeton);

  redirect(
    passation.statut === "soumise"
      ? `/passation/${passation.id}/resultat`
      : `/passation/${passation.id}`,
  );
}
