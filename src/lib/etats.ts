/**
 * Les états d'une invitation (specs §11.1), et leurs libellés.
 *
 * Ce module est volontairement **sans `server-only`** : les écrans
 * d'administration et le composant d'export, qui tourne dans le navigateur,
 * nomment les mêmes états. Les sortir d'`invitations.ts`, qui ne peut pas
 * franchir la frontière du client, évite d'en écrire une seconde liste qui
 * finirait par diverger de la première.
 */

export type EtatInvitation =
  | "creee"
  | "envoyee"
  | "commencee"
  | "soumise"
  | "expiree";

export const LIBELLE_ETAT: Record<EtatInvitation, string> = {
  creee: "créée, pas envoyée",
  envoyee: "envoyée",
  commencee: "commencée",
  soumise: "terminée",
  expiree: "expirée",
};
