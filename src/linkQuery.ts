// Lien [[…]] en cours de frappe dans la zone de saisie d'un commentaire, et classement des notes proposées.
// Module pur : aucun import d'obsidian (la recherche floue est passée en paramètre), testé seul.

/** Lien ouvert avant le curseur : position du `[[` et texte tapé depuis. */
export interface LinkQuery {
  from: number;
  query: string;
}

/**
 * Le curseur suit-il un `[[` encore ouvert ? On prend le dernier `[[` avant le curseur, sans `]]` ni saut de
 * ligne entre les deux. Rien n'est proposé pour une intégration `![[`, ni dès que la requête contient `|` ou
 * `#` : alias et titres se tapent à la main.
 */
export function linkQueryAt(text: string, caret: number): LinkQuery | null {
  if (caret < 0) return null;
  const before = text.slice(0, Math.min(caret, text.length));
  const from = before.lastIndexOf("[[");
  if (from < 0) return null;
  if (from > 0 && before[from - 1] === "!") return null;
  const query = before.slice(from + 2);
  if (query.includes("]]") || query.includes("\n") || query.includes("|") || query.includes("#")) return null;
  return { from, query };
}

/** Résultat d'une recherche floue (forme de `SearchResult` d'Obsidian). */
export interface FuzzyHit {
  score: number;
  matches: [number, number][];
}

/**
 * Note retenue : rang 0 si la correspondance tient tout entière dans son nom, 1 si elle déborde sur le dossier.
 * Au rang 0, `matches` est rapporté au nom (prêt pour le surlignage) ; au rang 1, il est vide.
 */
export interface RankedNote<T> {
  item: T;
  tier: 0 | 1;
  score: number;
  matches: [number, number][];
}

/**
 * Classe des notes pour une requête. Chaque note est cherchée une seule fois, sur son chemin sans extension
 * (`path`, qui finit par son nom `name`) : un appel de `match` par note, `calls` en donne le compte. Tri : nom
 * avant dossier, puis score décroissant, puis nom le plus court, puis ordre alphabétique. `matched` garde toutes
 * les notes retenues, dans l'ordre reçu : une requête qui prolonge celle-ci ne peut retenir qu'elles (une
 * correspondance floue est une sous-suite), ce qui permet de restreindre la recherche suivante.
 */
export function rankNotes<T>(
  items: readonly T[],
  name: (item: T) => string,
  path: (item: T) => string,
  match: (text: string) => FuzzyHit | null,
  limit: number,
): { top: RankedNote<T>[]; matched: T[]; calls: number } {
  const hits: RankedNote<T>[] = [];
  const matched: T[] = [];
  let calls = 0;
  for (const item of items) {
    const p = path(item);
    calls++;
    const hit = match(p);
    if (!hit) continue;
    matched.push(item);
    const start = p.length - name(item).length; // où commence le nom dans le chemin
    const inName = hit.matches.every(([from]) => from >= start);
    hits.push({
      item,
      tier: inName ? 0 : 1,
      score: hit.score,
      matches: inName ? hit.matches.map(([a, b]): [number, number] => [a - start, b - start]) : [],
    });
  }
  hits.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.score !== b.score) return b.score - a.score;
    const na = name(a.item);
    const nb = name(b.item);
    if (na.length !== nb.length) return na.length - nb.length;
    return na < nb ? -1 : na > nb ? 1 : 0;
  });
  return { top: hits.slice(0, limit), matched, calls };
}

/**
 * Remplace le texte de `from` au curseur par `[[linktext]]`. Un `]]` déjà présent juste après le curseur est
 * repris plutôt que doublé. Le curseur se place après le `]]`.
 */
export function insertLink(text: string, from: number, caret: number, linktext: string): { text: string; cursor: number } {
  let after = text.slice(caret);
  if (after.startsWith("]]")) after = after.slice(2);
  const link = `[[${linktext}]]`;
  return { text: text.slice(0, from) + link + after, cursor: from + link.length };
}
