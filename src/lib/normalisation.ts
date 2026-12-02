/**
 * Normalisation et comparaison des réponses saisies (specs §5.3).
 *
 * Tout l'enjeu : un élève de CM2 qui sait que 3,5 km font 3 500 mètres peut
 * écrire « 3500 », « 3 500 », « 3500 m » ou « 3500,0 ». Compter l'une de ces
 * formes fausse ne mesurerait plus la compétence mais la dactylographie.
 *
 * À l'inverse, la tolérance ne doit jamais effacer l'erreur qu'on cherche :
 * « 3,05 » et « 3,5 » restent deux réponses différentes, et un champ laissé
 * vide reste faux.
 *
 * Ce module ne touche ni à la base ni au réseau : il est testé en local
 * (`normalisation.test.ts`), et c'est la seule partie du projet où une
 * régression silencieuse se paierait en diagnostics faux.
 */

export type TypeSaisie = "nombre" | "texte" | "fraction" | "libre";

/** Espaces de toutes sortes, y compris insécables et fines. */
const ESPACES = /[\s     ]/g;

/** Ponctuation de fin de phrase : un élève qui recopie la phrase du sujet
 *  garde souvent le point final, ce n'est pas une erreur. */
const PONCTUATION_FINALE = /[.!?;:,]+$/;

/**
 * Pliage commun : minuscules, sans accent, sans espace.
 *
 * Les accents sont retirés pour la *comparaison* seulement — ils restent dans
 * la réponse telle que l'élève l'a écrite, et le bilan la montre telle quelle.
 * Un élève qui écrit « foret » au lieu de « forêt » maîtrise l'accord du
 * pluriel, qui est ce que la question mesure ; l'accent se corrige ailleurs.
 */
export function plier(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(ESPACES, "");
}

/**
 * Normalise une saisie selon le type attendu. Renvoie `null` quand la saisie
 * ne peut pas être interprétée dans ce type — un champ numérique où l'élève a
 * écrit du texte, par exemple.
 */
export function normaliser(
  valeur: string,
  type: TypeSaisie,
): string | null {
  if (type === "libre") return valeur.trim() === "" ? null : valeur.trim();

  let v = plier(valeur);
  if (v === "") return null;

  // Signes « moins » typographiques, apostrophes courbes, exposants des unités
  // d'aire et de volume : « cm² » et « cm2 » désignent la même chose.
  v = v
    .replace(/[−‒–—]/g, "-")
    .replace(/[’ʼ]/g, "'")
    .replace(/²/g, "2")
    .replace(/³/g, "3");

  if (type === "texte") {
    return v.replace(PONCTUATION_FINALE, "") || v;
  }

  if (type === "fraction") {
    // « : » est le signe de division de l'école primaire, « ÷ » celui des
    // calculatrices : les trois écritures désignent la même fraction.
    v = v.replace(/[:÷]/g, "/");
    const m = v.match(/^(-?\d+)\/(\d+)$/);
    if (!m) return null;
    return `${m[1]}/${m[2]}`;
  }

  // type === "nombre"
  // La virgule française et le point anglo-saxon sont acceptés tous les deux ;
  // les séparateurs de milliers ont déjà disparu avec les espaces.
  v = v.replace(/,/g, ".");
  const m = v.match(/^-?\d+(\.\d+)?$/);
  if (!m) return null;
  const nombre = Number(v);
  if (!Number.isFinite(nombre)) return null;
  // Forme canonique : 3500, 3500.0 et 3500.00 se comparent égaux.
  return String(nombre);
}

/**
 * Retire une unité écrite à la fin d'une saisie numérique, quand elle
 * correspond à celle qu'attend le champ ou à une unité courante.
 *
 * Le champ affiche déjà son unité à côté de la zone de saisie ; l'élève qui la
 * réécrit n'a pas tort, il est consciencieux.
 */
function retirerUnite(valeur: string, unite?: string | null): string {
  const v = plier(valeur).replace(/²/g, "2").replace(/³/g, "3");
  const unites = [
    unite ? plier(unite).replace(/²/g, "2").replace(/³/g, "3") : "",
    "euros",
    "euro",
    "e",
    "cm2",
    "cm",
    "mm",
    "km",
    "kg",
    "cl",
    "ml",
    "dl",
    "min",
    "h",
    "m2",
    "m",
    "g",
    "l",
  ].filter(Boolean);

  for (const u of unites.sort((a, b) => b.length - a.length)) {
    if (u && v.endsWith(u) && v.length > u.length) {
      const reste = v.slice(0, -u.length);
      // On ne retire l'unité que si ce qui précède est bien un nombre : sinon
      // « 16h35 » perdrait son « h » et deviendrait illisible.
      if (/^-?\d+([.,]\d+)?$/.test(reste)) return reste;
    }
  }
  return valeur;
}

/**
 * La saisie correspond-elle à l'une des réponses acceptées ?
 *
 * Les réponses acceptées sont normalisées de la même façon que la saisie :
 * le fichier de contenu peut donc les écrire lisiblement (« 3 500 »,
 * « ils prenaient »), sans se soucier de la forme canonique.
 */
export function estCorrecte(
  saisie: string | null | undefined,
  acceptees: readonly string[],
  type: TypeSaisie,
  unite?: string | null,
): boolean {
  if (type === "libre") return false; // une rédaction n'est jamais notée (§5.6)
  if (saisie == null || saisie.trim() === "") return false;

  const brute = type === "nombre" ? retirerUnite(saisie, unite) : saisie;
  const normalisee = normaliser(brute, type);
  if (normalisee === null) return false;

  return acceptees.some((a) => normaliser(a, type) === normalisee);
}
