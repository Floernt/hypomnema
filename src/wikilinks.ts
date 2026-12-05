// Liens Obsidian [[…]] dans le texte d'un commentaire. Module pur : aucun import d'obsidian, testé seul.
// Seuls les wikiliens sont reconnus ; le reste (Markdown, intégrations ![[…]]) reste du texte tel quel.

export type Segment = { type: "text"; text: string } | { type: "link"; link: string; display: string };

/** Libellé d'un lien sans alias, comme Obsidian l'affiche en lecture : « Note > Titre », « Titre » pour [[#Titre]]. */
function label(link: string): string {
  return link
    .split("#")
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" > ");
}

/** Lit l'intérieur de [[…]] : cible (titre compris) et libellé, ou null si le lien est vide. */
function readLink(inner: string): { link: string; display: string } | null {
  const bar = inner.indexOf("|");
  let target = bar < 0 ? inner : inner.slice(0, bar);
  // Dans un tableau, Obsidian écrit l'alias après « \| » : la barre oblique n'appartient pas à la cible.
  if (target.endsWith("\\")) target = target.slice(0, -1);
  const link = target.trim();
  const alias = bar < 0 ? "" : inner.slice(bar + 1).trim();
  const display = alias || label(link);
  return link && display ? { link, display } : null;
}

/**
 * Découpe un texte en segments texte et lien. Un lien ne traverse pas un saut de ligne ; des crochets non
 * fermés, un lien vide et une intégration ![[…]] restent du texte. La concaténation des segments (texte, et
 * libellé pour les liens) redonne le texte affiché, espaces et sauts de ligne compris.
 */
export function parseWikilinks(text: string): Segment[] {
  const out: Segment[] = [];
  let pos = 0; // début du texte pas encore émis
  let from = 0; // où chercher la prochaine fermeture
  for (;;) {
    const close = text.indexOf("]]", from);
    if (close < 0) break;
    from = close + 2;
    const open = close >= 2 ? text.lastIndexOf("[[", close - 2) : -1;
    if (open < pos) continue;
    if (open > 0 && text[open - 1] === "!") continue; // intégration : hors du périmètre
    const inner = text.slice(open + 2, close);
    if (inner.includes("\n")) continue;
    const l = readLink(inner);
    if (!l) continue;
    if (open > pos) out.push({ type: "text", text: text.slice(pos, open) });
    out.push({ type: "link", ...l });
    pos = from;
  }
  if (pos < text.length) out.push({ type: "text", text: text.slice(pos) });
  return out;
}

/** Cibles uniques des liens d'un texte, sans titre ni alias, dans l'ordre d'apparition. */
export function extractLinks(text: string): string[] {
  const seen = new Set<string>();
  for (const s of parseWikilinks(text)) {
    if (s.type !== "link") continue;
    const path = s.link.split("#")[0].trim();
    if (path) seen.add(path);
  }
  return [...seen];
}
