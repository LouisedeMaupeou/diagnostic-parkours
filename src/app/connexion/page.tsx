import type { Metadata } from "next";
import { BoutonLien } from "@/components/bouton";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";

/**
 * Connexion (§9, §10, §11).
 *
 * À l'étape 1 la page n'est qu'un repère : les comptes famille arrivent à
 * l'étape 5, l'accès professeur à l'étape 7. Elle existe pour que les liens
 * « Se connecter » de l'accueil ne tombent pas dans le vide.
 */
export const metadata: Metadata = {
  title: "Se connecter — Diagnostic Parkours",
};

export default function PageConnexion() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <h1 className="mb-4 text-[clamp(1.8rem,4vw,2.4rem)] font-black">
          Se connecter
        </h1>

        <div className="rounded-carte border-2 border-soleil bg-soleil/10 p-5">
          <strong className="mb-1 block text-encre">
            Les comptes n&apos;existent pas encore
          </strong>
          <p className="text-sm">
            Le compte famille est créé à la fin d&apos;un diagnostic (étape 5),
            et l&apos;accès professeur par l&apos;administration (étape 7). Si
            vous avez reçu un lien de diagnostic par email, vous n&apos;avez
            besoin d&apos;aucun compte : ouvrez simplement ce lien.
          </p>
        </div>

        <div className="mt-8">
          <BoutonLien href="/" variante="discret">
            Retour à l&apos;accueil
          </BoutonLien>
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}
