import { Entete } from "./marque";
import { PiedDePage } from "./pied-de-page";

/**
 * Gabarit commun aux trois pages légales (§13).
 *
 * `brouillon` affiche un bandeau tant que la page n'a pas été relue : ces
 * textes sont des trames, pas un avis juridique. Retirer le drapeau page par
 * page une fois le contenu validé.
 */
export function PageLegale({
  titre,
  maj,
  brouillon = true,
  children,
}: {
  titre: string;
  maj?: string;
  brouillon?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col px-[22px]">
      <Entete />

      <main className="pb-16">
        <h1 className="mb-2 text-[clamp(1.8rem,4vw,2.4rem)] font-black">
          {titre}
        </h1>
        {maj && (
          <p className="mb-6 text-sm opacity-70">Dernière mise à jour : {maj}</p>
        )}

        {brouillon && (
          <div className="rounded-carte mb-8 border-2 border-soleil bg-soleil/10 p-4 text-sm">
            <strong className="block text-encre">
              Trame non validée juridiquement
            </strong>
            Ce texte n&apos;est pas un avis juridique : il doit être relu par un
            conseil. Les passages affichés entre crochets, s&apos;il en reste,
            attendent encore une information.
          </div>
        )}

        <div className="space-y-6 [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
          {children}
        </div>
      </main>

      <PiedDePage />
    </div>
  );
}

/** Marqueur visible pour tout ce qui reste à renseigner. */
export function ACompleter({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded bg-soleil/30 px-1.5 py-0.5 font-bold text-encre">
      [{children}]
    </span>
  );
}
