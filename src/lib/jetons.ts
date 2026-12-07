import "server-only";

import { createHash, createHmac } from "node:crypto";

/**
 * Les jetons des liens que nous envoyons par email (specs §8.2).
 *
 * Deux familles de liens en dépendent — le lien de diagnostic d'une famille
 * (`invitations`) et le lien d'inscription d'un professeur
 * (`invitations_personnel`) — et toutes deux suivent le même principe : le
 * jeton n'est pas tiré au hasard puis stocké, il est **dérivé** de
 * l'identifiant de la ligne.
 *
 *     jeton = HMAC-SHA256(CLE_JETONS, message)
 *
 * La base ne garde que l'empreinte SHA-256 du jeton, qui sert de clé de
 * recherche. Un dump ne donne donc ni le jeton, ni le moyen de le recalculer.
 *
 * Ce détour résout un problème que le tirage au hasard ne sait pas résoudre :
 * **relancer quelqu'un sans casser son premier lien**. Un jeton tiré puis
 * haché n'est plus reproductible ; il faudrait en émettre un second, et le
 * lien déjà reçu mourrait dans la boîte mail de celui qui s'y fierait.
 *
 * Ce module est le seul endroit où la clé est lue. Deux lectures, c'est tôt ou
 * tard deux replis différents en l'absence de clé.
 */

const CLE_DEV = "cle-de-developpement-a-ne-jamais-utiliser-en-production";

export function cleJetons(): string {
  const cle = process.env.CLE_JETONS?.trim();
  if (cle) return cle;
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("CLE_JETONS absente : les liens envoyés seraient devinables.");
  }
  return CLE_DEV;
}

/**
 * Le jeton dérivé d'un message.
 *
 * Les appelants préfixent leur message par un domaine — `personnel:<id>` — de
 * façon qu'un jeton émis pour un usage ne vaille jamais pour un autre. Les
 * liens de diagnostic, émis avant l'introduction de ce module, dérivent de
 * l'identifiant nu : leur préfixer un domaine aujourd'hui invaliderait tous
 * les liens déjà dans les boîtes mail des familles.
 */
export const jetonHmac = (message: string): string =>
  createHmac("sha256", cleJetons()).update(message).digest("hex");

/** L'empreinte stockée en base, qui sert de clé de recherche. */
export const empreinte = (jeton: string): string =>
  createHash("sha256").update(jeton).digest("hex");

/** Un jeton bien formé — avant toute requête, pour ne pas en faire une. */
export const jetonBienForme = (jeton: string): boolean =>
  /^[0-9a-f]{64}$/.test(jeton);
