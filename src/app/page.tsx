import Link from "next/link";
import { BoutonLien } from "@/components/bouton";
import { LienAdmin } from "@/components/lien-admin";
import { Marque } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { DIAGNOSTICS_PREVUS, MATIERES, NIVEAUX, estPrevu } from "@/lib/referentiel";

const ETAPES = [
  {
    titre: "Choisissez la matière et le niveau",
    detail:
      "Mathématiques, français, ou les deux — de la 6ème à la Terminale. Le diagnostic porte sur les notions attendues à l'entrée dans la classe.",
  },
  {
    titre: "Votre enfant répond, seul, 30 minutes",
    detail:
      "Sans aide, sans cahier, sans calculatrice quand le sujet le précise. Le temps est indicatif : rien ne se verrouille, et il peut s'interrompre et reprendre.",
  },
  {
    titre: "Vous recevez un bilan par compétence",
    detail:
      "Pas seulement une note : la maîtrise notion par notion, les cinq chapitres à revoir en priorité, et la correction expliquée de chaque question.",
  },
] as const;

/** Une case de la grille des 14 diagnostics (§3). */
function CaseDiagnostic({
  codeMatiere,
  codeNiveau,
  libelle,
}: {
  codeMatiere: string;
  codeNiveau: string;
  libelle: string;
}) {
  const disponible = estPrevu(codeMatiere, codeNiveau);
  const duree = DIAGNOSTICS_PREVUS.find(
    (d) => d.matiere === codeMatiere && d.niveau === codeNiveau,
  )?.dureeMin;

  if (!disponible) {
    return (
      // Pas d'aria-disabled : le rôle `listitem` ne le porte pas, et
      // l'indisponibilité est déjà écrite en clair à droite du libellé — ce
      // qui vaut mieux pour un lecteur d'écran qu'un attribut ignoré.
      <li className="rounded-carte flex items-center justify-between gap-3 border-2 border-dashed border-ligne bg-white/55 px-4 py-3 text-sm">
        <span className="font-bold text-texte">{libelle}</span>
        <span className="shrink-0 text-xs text-texte">bientôt disponible</span>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={`/diagnostic/${codeMatiere}/${codeNiveau}`}
        className="rounded-carte flex items-center justify-between gap-3 border-2 border-ligne bg-white/80 px-4 py-3 no-underline transition hover:border-primaire hover:bg-white"
      >
        <span className="font-bold text-encre">{libelle}</span>
        <span className="shrink-0 text-xs font-bold text-primaire">
          {duree} min →
        </span>
      </Link>
    </li>
  );
}

export default function Accueil() {
  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col px-[22px]">
      <header className="flex items-center justify-between gap-4 py-5">
        <Marque lien={false} />
        <nav className="flex items-center gap-2">
          <LienAdmin
            sinon={
              <BoutonLien href="/connexion" variante="discret" taille="petite">
                Se connecter
              </BoutonLien>
            }
          />
        </nav>
      </header>

      <main className="flex-1 pb-16">
        {/* ---------------------------------------------------------------- */}
        <section className="py-10 sm:py-14">
          <p className="mb-3 text-sm font-extrabold tracking-wide text-primaire uppercase">
            Un service Parkours
          </p>
          <h1 className="mb-4 max-w-[26ch] text-[clamp(2rem,5vw,3.2rem)] font-black">
            Où en est votre enfant, vraiment&nbsp;?
          </h1>
          <p className="mb-8 max-w-[62ch] text-lg">
            Un diagnostic de trente minutes en mathématiques ou en français, de
            la 6ème à la Terminale. À la fin, pas une note de plus : la liste des
            notions acquises, de celles qui vacillent, et des cinq chapitres à
            reprendre en premier.
          </p>
          <div className="flex flex-wrap gap-3">
            <BoutonLien href="#choisir" taille="grande">
              Choisir un diagnostic
            </BoutonLien>
            <BoutonLien href="#lien-recu" variante="discret" taille="grande">
              J&apos;ai reçu un lien
            </BoutonLien>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section id="choisir" className="scroll-mt-6 py-10">
          <h2 className="mb-2 text-[clamp(1.5rem,3.5vw,2rem)] font-black">
            Choisissez la matière et le niveau
          </h2>
          <p className="mb-8 max-w-[62ch]">
            Cinq diagnostics sont ouverts aujourd&apos;hui : mathématiques et
            français à l&apos;entrée en 6ème, français à l&apos;entrée en 5ème,
            en 4ème et en 3ème.
            Les autres arrivent&nbsp;; les sujets sont en cours de préparation.
          </p>

          <div className="grid gap-8 sm:grid-cols-2">
            {MATIERES.map((m) => (
              <div key={m.code}>
                <h3 className="mb-3 text-lg font-extrabold">{m.libelle}</h3>
                <ul className="flex flex-col gap-2">
                  {NIVEAUX.map((n) => (
                    <CaseDiagnostic
                      key={n.code}
                      codeMatiere={m.code}
                      codeNiveau={n.code}
                      libelle={n.libelleLong}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section className="rounded-carte my-10 bg-fond-doux/80 px-6 py-10 sm:px-10">
          <h2 className="mb-8 text-[clamp(1.5rem,3.5vw,2rem)] font-black">
            Comment ça se passe
          </h2>
          <ol className="grid gap-6 sm:grid-cols-3">
            {ETAPES.map((e, i) => (
              <li key={e.titre}>
                <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-primaire text-base font-black text-white">
                  {i + 1}
                </span>
                <h3 className="mb-1 text-base font-extrabold">{e.titre}</h3>
                <p className="text-sm">{e.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section id="lien-recu" className="scroll-mt-6 grid gap-8 py-10 sm:grid-cols-2">
          <div>
            <h2 className="mb-3 text-xl font-extrabold">
              Vous avez reçu un lien de l&apos;équipe Parkours
            </h2>
            <p className="mb-3">
              Ouvrez-le simplement&nbsp;: il porte déjà la matière et le niveau,
              et votre enfant n&apos;a qu&apos;à saisir son prénom et son nom.
              Aucun compte à créer.
            </p>
            <p className="text-sm text-texte">
              Le même lien donnera accès au bilan et à la correction une fois le
              diagnostic terminé. Conservez-le&nbsp;: il reste valable un an.
            </p>
          </div>
          <div>
            <h2 className="mb-3 text-xl font-extrabold">
              Vous venez de votre propre initiative
            </h2>
            <p className="mb-3">
              Choisissez le diagnostic ci-dessus et laissez votre enfant le
              passer. À la fin, vous créerez un compte pour accéder au bilan et
              le retrouver plus tard.
            </p>
            <p className="text-sm text-texte">
              C&apos;est gratuit, et nous ne demandons que ce que le bilan exige
              — pas de date de naissance, pas d&apos;adresse.
            </p>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        <section className="rounded-carte border-2 border-ligne bg-white/70 px-6 py-8">
          <h2 className="mb-2 text-xl font-extrabold">Vous êtes professeur&nbsp;?</h2>
          <p className="mb-4 max-w-[62ch]">
            L&apos;accès professeur permet de retrouver un élève par son nom et
            de lire la synthèse de son diagnostic avant le premier cours.
          </p>
          <BoutonLien href="/connexion" variante="discret">
            Accès professeur
          </BoutonLien>
        </section>
      </main>

      <PiedDePage />
    </div>
  );
}
