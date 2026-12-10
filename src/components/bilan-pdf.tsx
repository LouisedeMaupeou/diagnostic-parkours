import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";

import {
  NIVEAUX_MAITRISE,
  STATUTS_CHANTIER,
  chantiersDansLOrdre,
  phraseLivret,
  type BilanComplet,
  type ChantierBilan,
  type QuestionCorrigee,
} from "@/lib/correction.ts";

/**
 * Le bilan en PDF (§7.2).
 *
 * **Il évolue avec `bilan.tsx`** : même objet `BilanComplet`, même contenu,
 * seule la mise en forme est dupliquée — jamais un calcul. Un bilan imprimé
 * qui ne dirait pas la même chose que l'écran serait pire que pas de PDF.
 *
 * Les polices ne sont pas enregistrées : Helvetica, embarquée par défaut,
 * couvre le français accentué. Une police personnalisée obligerait à
 * distribuer un fichier avec la fonction serveur, pour un gain qui ne vaut pas
 * ce risque de déploiement.
 */

const ENCRE = "#12263a";
const TEXTE = "#3d4b5c";
const LIGNE = "#e2e8f3";
const PRIMAIRE = "#2563eb";
const DOUX = "#f1f5fd";

const s = StyleSheet.create({
  page: {
    paddingTop: 38,
    paddingBottom: 46,
    paddingHorizontal: 42,
    fontSize: 9.5,
    color: TEXTE,
    lineHeight: 1.45,
    fontFamily: "Helvetica",
  },
  surtitre: { fontSize: 8, color: PRIMAIRE, letterSpacing: 1, marginBottom: 3 },
  titre: { fontSize: 20, color: ENCRE, fontFamily: "Helvetica-Bold" },
  sousTitre: { fontSize: 9, color: TEXTE, marginBottom: 16 },
  h2: {
    fontSize: 12.5,
    color: ENCRE,
    fontFamily: "Helvetica-Bold",
    marginTop: 16,
    marginBottom: 6,
  },
  h3: {
    fontSize: 10,
    color: ENCRE,
    fontFamily: "Helvetica-Bold",
    marginTop: 10,
    marginBottom: 4,
  },
  bandeau: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: LIGNE,
    borderRadius: 6,
    padding: 12,
    marginBottom: 6,
  },
  chiffreBloc: { marginRight: 34 },
  etiquette: { fontSize: 7.5, color: TEXTE, letterSpacing: 0.6 },
  chiffre: { fontSize: 19, color: ENCRE, fontFamily: "Helvetica-Bold" },
  chiffrePetit: { fontSize: 11, color: TEXTE },
  objectif: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: LIGNE,
    borderRadius: 6,
    padding: 9,
    marginBottom: 5,
  },
  rang: {
    width: 16,
    fontSize: 11,
    color: PRIMAIRE,
    fontFamily: "Helvetica-Bold",
  },
  ligneCompetence: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: LIGNE,
    paddingVertical: 3,
  },
  pastille: {
    fontSize: 7.5,
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 7,
  },
  question: {
    borderWidth: 1,
    borderColor: LIGNE,
    borderRadius: 6,
    padding: 9,
    marginBottom: 6,
  },
  enTeteQuestion: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  numero: { fontSize: 11, color: ENCRE, fontFamily: "Helvetica-Bold", marginRight: 6 },
  badge: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 7,
    marginRight: 5,
  },
  bloc: { backgroundColor: DOUX, borderRadius: 4, padding: 7, marginTop: 4 },
  petitTitre: {
    fontSize: 7.5,
    color: TEXTE,
    letterSpacing: 0.6,
    marginBottom: 2,
    fontFamily: "Helvetica-Bold",
  },
  // `left` et `right` ensemble ne suffisent pas à react-pdf pour calculer une
  // largeur : `justifyContent: space-between` partait alors d'une largeur
  // indéfinie et produisait un nombre que l'écrivain PDF refuse
  // (« unsupported number: -1.8e+21 »). On donne la largeur, et chaque moitié
  // s'aligne elle-même.
  pied: {
    position: "absolute",
    bottom: 22,
    left: 42,
    width: 511, // A4 (595 pt) moins les deux marges de 42
    fontSize: 7.5,
    color: TEXTE,
    flexDirection: "row",
  },
});

const VERT = NIVEAUX_MAITRISE.maitrise.couleur;
const ROUGE = NIVEAUX_MAITRISE.non_maitrise.couleur;

/**
 * Helvetica, la police embarquée par défaut, n'encode que le jeu WinAnsi.
 * Quelques caractères typographiques courants en mathématiques n'en font pas
 * partie — au premier rang desquels le **signe moins** U+2212, que les sujets
 * utilisent dans « 1 − 0,3 ». react-pdf ne trouve alors aucune largeur de
 * glyphe, le calcul de mise en page part à l'infini, et le rendu échoue tout
 * entier sur « unsupported number: -1.8e+21 » — sans jamais nommer le
 * caractère fautif.
 *
 * On les remplace donc par leur équivalent encodable. Les tirets cadratin et
 * demi-cadratin, les guillemets français et l'apostrophe courbe sont, eux,
 * dans WinAnsi : ils restent tels quels.
 */
const REMPLACEMENTS: Array<[RegExp, string]> = [
  [/−/g, "-"], // signe moins mathématique
  [/[    ]/g, " "], // espaces fines et insécables étroites
  [/⁄/g, "/"], // barre de fraction
  [/≤/g, "<="],
  [/≥/g, ">="],
  [/≠/g, "!="],
  [/≈/g, "~"],
  [/→/g, "->"],
];

function sain(valeur: string): string {
  return REMPLACEMENTS.reduce((s, [de, vers]) => s.replace(de, vers), valeur);
}

/** Nettoie récursivement toutes les chaînes du bilan avant le rendu. */
function assainir<T>(valeur: T): T {
  if (typeof valeur === "string") return sain(valeur) as T;
  if (Array.isArray(valeur)) return valeur.map(assainir) as T;
  if (valeur && typeof valeur === "object") {
    return Object.fromEntries(
      Object.entries(valeur).map(([cle, v]) => [cle, assainir(v)]),
    ) as T;
  }
  return valeur;
}

function etatQuestion(q: QuestionCorrigee) {
  if (!q.aRepondu) return { texte: "Sans réponse", fond: LIGNE, encre: TEXTE };
  if (q.correcte === null) return { texte: "Non noté", fond: LIGNE, encre: TEXTE };
  return q.correcte
    ? { texte: "Juste", fond: VERT, encre: "#ffffff" }
    : { texte: "À revoir", fond: ROUGE, encre: "#ffffff" };
}

/**
 * Une question corrigée.
 *
 * Pas de `wrap={false}` sur la boîte, et aucune `View` imbriquée dans le corps :
 * ce sont les deux formes qui font échouer tout le document sur
 * « unsupported number: -1.8e+21 », sans que le moteur de react-pdf dise
 * laquelle. Les questions peuvent donc se couper entre deux pages — moins
 * joli, mais le bilan existe.
 */
function QuestionPdf({ question }: { question: QuestionCorrigee }) {
  const etat = etatQuestion(question);
  const notees = question.champs.filter((c) => c.typeSaisie !== "libre");
  const redactions = question.champs.filter((c) => c.typeSaisie === "libre");

  return (
    <View style={s.question}>
      <View style={s.enTeteQuestion}>
        <Text style={s.numero}>{question.numeroAffiche}</Text>
        <Text style={[s.badge, { backgroundColor: etat.fond, color: etat.encre }]}>
          {etat.texte}
        </Text>
        {question.estDefi && (
          <Text style={[s.badge, { backgroundColor: "#ffc53d", color: ENCRE }]}>
            Défi
          </Text>
        )}
        <Text style={{ fontSize: 7.5, color: TEXTE }}>
          {question.points} / {question.pointsMax} pt
        </Text>
      </View>

      <Text style={{ marginBottom: 3 }}>{question.enonce}</Text>

      {question.options.map((o) => (
        <Text
          key={o.lettre}
          style={{
            color: o.estCorrecte ? VERT : o.choisie ? ROUGE : TEXTE,
            fontFamily: o.estCorrecte ? "Helvetica-Bold" : "Helvetica",
          }}
        >
          {o.lettre}. {o.libelle}
          {o.estCorrecte ? "   (réponse attendue)" : ""}
          {o.choisie ? "   (ta réponse)" : ""}
        </Text>
      ))}

      {question.ordreAttendu.length > 0 && (
        <View style={{ marginTop: 3 }}>
          {/* Pas de `Text` stylé imbriqué dans un autre `Text` : les marges
              d'un style de bloc appliquées à un fragment en ligne font
              dérailler le calcul de mise en page de react-pdf. */}
          <Text style={s.petitTitre}>TA RÉPONSE</Text>
          <Text>
            {question.ordreDonne.length > 0
              ? question.ordreDonne.join("  <  ")
              : "— rien n'a été rangé"}
          </Text>
          <Text style={{ color: VERT, fontFamily: "Helvetica-Bold" }}>
            Réponse attendue : {question.ordreAttendu.join("  <  ")}
          </Text>
        </View>
      )}

      {/* Largeurs en points, pas en pourcentages ni en flex : c'est la seule
          forme qui ne fasse pas dérailler react-pdf dans une rangée imbriquée
          à trois colonnes. Les tentatives en « 33% » puis en
          `flexGrow/flexBasis` échouaient toutes deux sur un nombre aberrant,
          sans message exploitable. 491 pt = largeur utile d'une question. */}
      {/* Une ligne de texte par champ, et non une rangée de colonnes.
          Six essais successifs — pourcentages, flexGrow, largeurs en points,
          avec et sans wrap — ont tous fait échouer le rendu sur
          « unsupported number: -1.8e+21 » dès que deux View imbriquées se
          suivaient dans la boîte d'une question. Le moteur de mise en page de
          react-pdf ne dit pas pourquoi ; une ligne à segments colorés se lit
          aussi bien sur un bilan imprimé, et elle, elle rend. */}
      {notees.map((c, i) => (
        <Text key={i} style={{ color: c.correcte ? VERT : ROUGE }}>
          {c.libelle ? `${c.libelle} : ` : ""}
          {c.saisie === "" ? "sans réponse" : c.saisie}
          {c.correcte ? "  (juste)" : "  (à revoir)"}
          {"    attendu : "}
          {c.attendue}
          {c.unite ? ` ${c.unite}` : ""}
        </Text>
      ))}

      {redactions.map((c, i) => (
        <View key={i} style={s.bloc}>
          <Text style={s.petitTitre}>
            {(c.libelle ?? "Ta rédaction").toUpperCase()} — NON NOTÉ
          </Text>
          <Text>{c.saisie || "rien n'a été écrit"}</Text>
        </View>
      ))}

      {question.explication ? (
        <View style={s.bloc}>
          <Text style={s.petitTitre}>EXPLICATION</Text>
          <Text>{question.explication}</Text>
        </View>
      ) : null}

      {question.erreurRevelatrice ? (
        <View style={[s.bloc, { backgroundColor: "#fbeeec" }]}>
          <Text style={s.petitTitre}>L&apos;ERREUR À COMPRENDRE</Text>
          <Text>{question.erreurRevelatrice}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Les chantiers (§7.3), comme à l'écran (`chantiers.tsx`). Le détail du
 * tuteur n'est écrit que s'il est dans l'objet, c'est-à-dire si le PDF a été
 * demandé par le personnel : le PDF d'une famille ne porte pas les pages du
 * livret.
 *
 * Une boîte par chantier, comme les objectifs : des lignes de `Text` dans une
 * seule `View` intérieure, rien de plus imbriqué (cf. `QuestionPdf`).
 */
function ChantiersPdf({ chantiers }: { chantiers: ChantierBilan[] }) {
  const priorites = chantiers.filter((c) => c.statut === "priorite").length;
  return (
    <>
      <Text style={s.h2}>
        {priorites > 0
          ? `${priorites} chantier${priorites > 1 ? "s" : ""} à travailler en priorité`
          : "Aucun chantier à travailler en priorité"}
      </Text>
      {chantiersDansLOrdre(chantiers).map((c) => {
        const statut = STATUTS_CHANTIER[c.statut];
        const livret = c.personnel ? phraseLivret(c.personnel.livretPages) : null;
        const detail = c.personnel && c.statut !== "acquis";
        return (
          <View key={c.libelle} style={s.objectif} wrap={false}>
            <Text style={s.rang}>{c.rang ?? ""}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: ENCRE, fontFamily: "Helvetica-Bold" }}>
                {c.libelle} — {c.pourcentage} %
              </Text>
              <Text style={{ fontSize: 8.5, color: statut.couleur }}>
                {statut.libelle} · {c.questionsEvaluees - c.questionsRatees} question
                {c.questionsEvaluees - c.questionsRatees > 1 ? "s" : ""} réussie
                {c.questionsEvaluees - c.questionsRatees > 1 ? "s" : ""} sur{" "}
                {c.questionsEvaluees}
              </Text>
              {detail && c.personnel!.questionsRatees.length > 0 ? (
                <Text style={{ fontSize: 8.5 }}>
                  Questions ratées :{" "}
                  {c.personnel!.questionsRatees.map((q) => q.reference).join(", ")}
                </Text>
              ) : null}
              {detail
                ? c.personnel!.questionsRatees
                    .filter((q) => q.erreurRevelatrice)
                    .map((q) => (
                      <Text key={q.reference} style={{ fontSize: 8 }}>
                        {q.reference} — {q.erreurRevelatrice}
                      </Text>
                    ))
                : null}
              {detail && livret ? (
                <Text style={{ fontSize: 8.5, color: ENCRE, fontFamily: "Helvetica-Bold" }}>
                  {livret}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </>
  );
}

export function BilanPdf({ bilan: brut }: { bilan: BilanComplet }) {
  const bilan = assainir(brut);
  const pourcentage =
    bilan.scoreMax > 0 ? Math.round((bilan.score / bilan.scoreMax) * 100) : 0;
  const minutes = Math.max(1, Math.round(bilan.secondesPassees / 60));
  const domaines = [...new Set(bilan.competences.map((c) => c.domaine))];
  const aRevoir = bilan.competences.filter((c) => c.niveau !== "maitrise").length;
  const date = new Date(bilan.soumiseLe).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const pied = (
    <View style={s.pied} fixed>
      <Text style={{ flexGrow: 1 }}>
        {bilan.elevePrenom} {bilan.eleveNom} — {bilan.diagnosticTitre}
      </Text>
      <Text
        style={{ textAlign: "right" }}
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </View>
  );

  return (
    <Document
      title={`Bilan — ${bilan.elevePrenom} ${bilan.eleveNom}`}
      author="Parkours"
    >
      <Page size="A4" style={s.page}>
        <Text style={s.surtitre}>BILAN DU DIAGNOSTIC</Text>
        <Text style={s.titre}>
          {bilan.elevePrenom} {bilan.eleveNom}
        </Text>
        <Text style={s.sousTitre}>
          {bilan.diagnosticTitre} — passé le {date}, en {minutes} minute
          {minutes > 1 ? "s" : ""}.
        </Text>

        <View style={s.bandeau}>
          <View style={s.chiffreBloc}>
            <Text style={s.etiquette}>SCORE</Text>
            <Text style={s.chiffre}>
              {bilan.score}
              <Text style={s.chiffrePetit}> / {bilan.scoreMax}</Text>
            </Text>
            <Text style={{ fontSize: 8 }}>{pourcentage} % de réussite</Text>
          </View>
          {bilan.defisTotal > 0 && (
            <View style={s.chiffreBloc}>
              <Text style={s.etiquette}>QUESTIONS DÉFI</Text>
              <Text style={s.chiffre}>
                {bilan.defisReussis}
                <Text style={s.chiffrePetit}> / {bilan.defisTotal}</Text>
              </Text>
              <Text style={{ fontSize: 8 }}>comptées à part</Text>
            </View>
          )}
          <View style={s.chiffreBloc}>
            <Text style={s.etiquette}>NOTIONS À REVOIR</Text>
            <Text style={s.chiffre}>
              {aRevoir}
              <Text style={s.chiffrePetit}> / {bilan.competences.length}</Text>
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 8, marginBottom: 4 }}>
          Le score global compte moins que la suite : c&apos;est la grille par
          compétence qui dit où en est l&apos;élève.
        </Text>

        {bilan.chantiers.length > 0 ? (
          <ChantiersPdf chantiers={bilan.chantiers} />
        ) : (
          <>
            <Text style={s.h2}>
              {bilan.objectifs.length > 0
                ? `${bilan.objectifs.length} chapitre${bilan.objectifs.length > 1 ? "s" : ""} à revoir en priorité`
                : "Aucun chapitre prioritaire"}
            </Text>
            {bilan.objectifs.length === 0 ? (
              <Text>
                Toutes les compétences évaluées sont maîtrisées. Les questions Défi
                sont une bonne piste pour aller plus loin.
              </Text>
            ) : (
              bilan.objectifs.map((o) => (
                <View key={o.rang} style={s.objectif} wrap={false}>
                  <Text style={s.rang}>{o.rang}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: ENCRE, fontFamily: "Helvetica-Bold" }}>
                      {o.intitule}
                    </Text>
                    {o.pourquoi ? (
                      <Text style={{ fontSize: 8.5 }}>{o.pourquoi}</Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </>
        )}

        <Text style={s.h2}>Compétence par compétence</Text>
        {domaines.map((domaine) => (
          <View key={domaine} wrap={false}>
            <Text style={s.h3}>{domaine.toUpperCase()}</Text>
            {bilan.competences
              .filter((c) => c.domaine === domaine)
              .map((c) => (
                <View key={c.libelle} style={s.ligneCompetence}>
                  <Text style={{ flex: 1 }}>{c.libelle}</Text>
                  <Text style={{ fontSize: 8, marginRight: 6 }}>
                    {c.points} / {c.pointsMax}
                  </Text>
                  <Text
                    style={[
                      s.pastille,
                      { backgroundColor: NIVEAUX_MAITRISE[c.niveau].couleur },
                    ]}
                  >
                    {NIVEAUX_MAITRISE[c.niveau].libelle}
                  </Text>
                </View>
              ))}
          </View>
        ))}
        {pied}
      </Page>

      <Page size="A4" style={s.page}>
        <Text style={s.h2}>Correction</Text>
        <Text style={{ fontSize: 8, marginBottom: 6 }}>
          Question par question : ce qui a été répondu, ce qui était attendu, et
          pourquoi.
        </Text>

        {bilan.parties.map((partie) => (
          <View key={partie.ordre}>
            <Text style={s.h3}>
              PARTIE {partie.ordre} — {partie.titre.toUpperCase()}
            </Text>
            {partie.questions.map((q) => (
              <QuestionPdf key={q.id} question={q} />
            ))}
          </View>
        ))}
        {pied}
      </Page>
    </Document>
  );
}
