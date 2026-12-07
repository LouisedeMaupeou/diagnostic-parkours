import Link from "next/link";

import { seDeconnecter } from "@/app/connexion/actions";
import { Entete } from "@/components/marque";

/**
 * L'en-tête des écrans d'administration (§11).
 *
 * La recherche d'élève en fait partie : un administrateur a tout ce qu'a un
 * professeur, et il n'a pas à se souvenir d'une adresse pour y accéder.
 */

const LIENS = [
  { href: "/admin/campagnes", libelle: "Campagnes" },
  { href: "/admin/comptes", libelle: "Comptes" },
  { href: "/admin/professeurs", libelle: "Professeurs" },
  { href: "/admin/contenu", libelle: "Contenu" },
  { href: "/professeur", libelle: "Élèves" },
  { href: "/health", libelle: "Santé" },
  // Un compte du personnel naît avec un mot de passe provisoire (§11.4) : il
  // lui faut un chemin pour en sortir, visible là où il travaille.
  { href: "/nouveau-mot-de-passe", libelle: "Mot de passe" },
] as const;

export function EnteteAdmin({ actif }: { actif?: string }) {
  return (
    <Entete
      droite={
        <div className="flex flex-wrap items-center gap-4">
          <nav className="flex flex-wrap items-center gap-4">
            {LIENS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={actif === l.href ? "page" : undefined}
                className={`text-sm no-underline hover:underline ${
                  actif === l.href
                    ? "font-extrabold text-encre"
                    : "font-bold text-primaire"
                }`}
              >
                {l.libelle}
              </Link>
            ))}
          </nav>
          <form action={seDeconnecter}>
            <button
              type="submit"
              className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
            >
              Se déconnecter
            </button>
          </form>
        </div>
      }
    />
  );
}
