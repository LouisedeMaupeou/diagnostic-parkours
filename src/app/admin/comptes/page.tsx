import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { ComptesPersonnel } from "@/components/comptes-personnel";
import { EnteteAdmin } from "@/components/entete-admin";
import { accesAdministrationAutorise } from "@/lib/acces.ts";
import { listerPersonnel } from "@/lib/administration.ts";

/**
 * Les comptes du personnel (§11.4).
 *
 * Le rôle `admin` ne se donne pas d'ici : il exige une adresse inscrite dans
 * `administrateurs_autorises`, et cette table se modifie en base. Un écran
 * qui permettrait de se nommer administrateur n'aurait plus de liste blanche
 * qu'au nom.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Comptes — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageComptes() {
  if (!(await accesAdministrationAutorise())) notFound();

  const comptes = await listerPersonnel();

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <EnteteAdmin actif="/admin/comptes" />

      <main className="flex-1 py-6">
        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Comptes du personnel
        </h1>
        <p className="mb-8 max-w-[64ch] text-sm text-texte">
          Les professeurs lisent tous les dossiers d&apos;élèves et n&apos;y
          écrivent rien. Chacune de leurs consultations est enregistrée.
        </p>

        <ComptesPersonnel comptes={comptes} />

        <section className="rounded-carte mt-10 border-2 border-ligne bg-white/70 p-6 text-sm">
          <h2 className="mb-2 text-lg font-extrabold text-encre">
            Pour nommer un administrateur
          </h2>
          <p className="mb-3 max-w-[64ch]">
            Le rôle <code>admin</code>{" "}n&apos;est accordé qu&apos;à une adresse
            inscrite dans <code>administrateurs_autorises</code>, et il se donne
            en ligne de commande. C&apos;est volontaire : un écran qui
            permettrait de se nommer administrateur viderait la liste blanche de
            son sens.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-fond-doux p-3 text-xs">
            npm run definir-role -- stages@parkours.fr admin --creer
          </pre>
        </section>
      </main>
    </div>
  );
}
