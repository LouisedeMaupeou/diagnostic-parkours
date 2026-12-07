import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { FormulaireConnexion } from "@/components/formulaire-connexion";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { utilisateurCourant } from "@/lib/comptes.ts";

/**
 * Connexion (§9.5).
 *
 * Un compte se crée à la fin d'un diagnostic, jamais ici : c'est pourquoi
 * cette page ne propose pas d'inscription, mais renvoie vers le choix d'un
 * diagnostic.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Se connecter — Diagnostic Parkours",
};

export default async function PageConnexion({
  searchParams,
}: {
  searchParams: Promise<{ compte?: string }>;
}) {
  if (await utilisateurCourant()) redirect("/mes-diagnostics");

  const { compte } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="flex-1 py-8">
        <h1 className="mb-6 text-[clamp(1.7rem,4vw,2.3rem)] font-black">
          Se connecter
        </h1>

        {compte === "cree" && (
          <p className="rounded-carte mb-6 border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-4 text-sm font-bold text-encre">
            Votre compte est créé. Connectez-vous avec le mot de passe que
            vous venez de choisir.
          </p>
        )}

        <FormulaireConnexion />

        <p className="mt-4 text-sm">
          <Link href="/mot-de-passe-oublie" className="underline">
            Mot de passe oublié&nbsp;?
          </Link>
        </p>

        <div className="mt-8 border-t border-ligne pt-6 text-sm text-texte">
          <p className="mb-2">
            <strong className="text-encre">Pas encore de compte&nbsp;?</strong>{" "}
            Il se crée à la fin d&apos;un diagnostic —{" "}
            <Link href="/#choisir" className="underline">
              choisissez-en un
            </Link>
            .
          </p>
          <p>
            <strong className="text-encre">
              Vous avez reçu un lien par email&nbsp;?
            </strong>{" "}
            Ouvrez-le directement, il ne demande aucun compte.
          </p>
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}
