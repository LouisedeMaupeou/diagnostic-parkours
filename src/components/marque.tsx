import Link from "next/link";

import { LienAdmin } from "./lien-admin";

/**
 * Le nom du service. Même traitement typographique qu'admissible — mot en
 * noir d'encre, point en bleu primaire — pour que les deux sites se lisent
 * comme deux services de la même maison.
 */
export function Marque({ lien = true }: { lien?: boolean }) {
  const mot = (
    <span className="text-[1.4rem] leading-none font-black tracking-tight text-encre">
      Diagnostic<span className="text-primaire">.</span>
    </span>
  );

  return lien ? (
    <Link href="/" className="no-underline" aria-label="Accueil">
      {mot}
    </Link>
  ) : (
    mot
  );
}

/**
 * En-tête commun aux pages intérieures.
 *
 * Sans contenu à droite — les pages légales, par exemple — il porte le
 * raccourci vers l'administration, qui ne s'affiche qu'à quelqu'un de
 * connecté (`LienAdmin`). Les écrans qui ont déjà leur propre navigation
 * passent `droite` et gardent la main.
 */
export function Entete({ droite }: { droite?: React.ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <Marque />
      {droite ?? <LienAdmin />}
    </header>
  );
}
