import Link from "next/link";
import type { Metadata } from "next";

import { FormulaireOubli } from "@/components/formulaire-oubli";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";

/**
 * Mot de passe oublié (§9.5).
 *
 * La même page pour une famille, un professeur et un administrateur : ce sont
 * les mêmes comptes, et trois parcours séparés n'auraient apporté que trois
 * occasions de diverger.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mot de passe oublié — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageMotDePasseOublie({
  searchParams,
}: {
  searchParams: Promise<{ lien?: string }>;
}) {
  const { lien } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <h1 className="mb-3 text-[clamp(1.7rem,4vw,2.3rem)] font-black">
          Mot de passe oublié
        </h1>
        <p className="mb-6 text-sm text-texte">
          Indiquez l&apos;adresse de votre compte : nous vous envoyons un lien
          pour en choisir un nouveau.
        </p>

        {lien && (
          <p
            role="alert"
            className="rounded-carte mb-6 border-2 border-soleil bg-soleil/10 p-4 text-sm font-bold text-encre"
          >
            {lien === "expire"
              ? "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau ci-dessous."
              : "Ce lien est incomplet. Recopiez-le en entier, ou demandez-en un nouveau."}
          </p>
        )}

        <FormulaireOubli />

        <div className="mt-8 border-t border-ligne pt-6 text-sm text-texte">
          <p className="mb-2">
            <Link href="/connexion" className="underline">
              Revenir à la connexion
            </Link>
          </p>
          <p>
            <strong className="text-encre">
              Vous avez reçu un lien de diagnostic&nbsp;?
            </strong>{" "}
            Il ne demande aucun compte ni mot de passe : ouvrez-le directement.
          </p>
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}
