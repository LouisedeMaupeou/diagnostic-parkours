"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

/**
 * Le raccourci vers l'administration, en haut à droite des pages publiques.
 *
 * Il n'apparaît que si le navigateur porte un cookie de session Supabase,
 * c'est-à-dire si quelqu'un est connecté. Trois raisons :
 *
 *  - une famille n'a rien à faire d'un bouton « Admin », et cliquer dessus
 *    pour tomber sur une page introuvable est une mauvaise première
 *    impression ;
 *  - poser la question au serveur rendrait l'accueil dynamique et lui
 *    coûterait un aller-retour vers la base **à chaque visite**, pour un lien
 *    utile à deux personnes ;
 *  - le composant est client, donc l'accueil reste une page statique.
 *
 * **Ce n'est pas un contrôle d'accès.** La présence d'un cookie ne prouve ni
 * que la session est valide, ni que son titulaire est administrateur : un
 * parent connecté verra le lien, et recevra un 404 en l'ouvrant. Le vrai
 * garde-fou est côté serveur (`accesAdministrationAutorise`, §11) et il ne
 * bouge pas d'un pouce. Ceci n'est qu'un raccourci d'affichage.
 */
/** Le cookie de session de Supabase s'appelle `sb-<projet>-auth-token`. */
const COOKIE_SESSION = /(^|;\s*)sb-[a-z0-9]+-auth-token/;

/** Rien à écouter : le cookie ne change pas pendant la vie de la page. */
const neRienEcouter = () => () => {};

function sessionPresente() {
  try {
    return COOKIE_SESSION.test(document.cookie);
  } catch {
    // Cookies inaccessibles : on n'affiche rien, ce qui est le bon défaut.
    return false;
  }
}

export function LienAdmin({ sinon = null }: { sinon?: React.ReactNode }) {
  // `useSyncExternalStore` plutôt qu'un effet : le serveur rend « absent », le
  // navigateur rend la vraie valeur, et il n'y a ni écart d'hydratation ni
  // écriture d'état depuis un effet.
  const connecte = useSyncExternalStore(
    neRienEcouter,
    sessionPresente,
    () => false,
  );

  // `sinon` est ce qu'on montre à qui n'est pas connecté : sur l'accueil, le
  // bouton « Se connecter », qu'il remplace plutôt que de s'ajouter à côté.
  // Afficher les deux revenait à proposer de se connecter à quelqu'un qui
  // l'est déjà.
  if (!connecte) return <>{sinon}</>;

  return (
    <Link
      href="/admin/campagnes"
      className="inline-flex cursor-pointer items-center rounded-full border-2 border-ligne bg-transparent px-5 py-2.5 text-sm font-bold text-encre no-underline transition hover:bg-fond-doux"
    >
      Admin
    </Link>
  );
}
