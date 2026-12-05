import { describe, expect, it } from "vitest";
import { extractLinks, parseWikilinks, type Segment } from "../src/wikilinks";

/** Texte tel qu'il s'affiche : les liens remplacés par leur libellé. */
const shown = (segs: Segment[]) => segs.map((s) => (s.type === "text" ? s.text : s.display)).join("");
const links = (segs: Segment[]) => segs.filter((s) => s.type === "link");

describe("parseWikilinks", () => {
  it("rend un texte sans lien en un seul segment", () => {
    expect(parseWikilinks("Une idée, sans lien.")).toEqual([{ type: "text", text: "Une idée, sans lien." }]);
  });

  it("rend une chaîne vide sans segment", () => {
    expect(parseWikilinks("")).toEqual([]);
  });

  it("reconnaît un lien simple, avec le texte autour", () => {
    expect(parseWikilinks("Voir [[Note]] ici")).toEqual([
      { type: "text", text: "Voir " },
      { type: "link", link: "Note", display: "Note" },
      { type: "text", text: " ici" },
    ]);
  });

  it("affiche l'alias et garde la cible", () => {
    expect(links(parseWikilinks("[[Dossier/Note|cette note]]"))).toEqual([
      { type: "link", link: "Dossier/Note", display: "cette note" },
    ]);
  });

  it("garde le titre dans la cible et l'affiche comme Obsidian", () => {
    expect(links(parseWikilinks("[[Note#Titre]]"))).toEqual([{ type: "link", link: "Note#Titre", display: "Note > Titre" }]);
    expect(links(parseWikilinks("[[Note#Titre|alias]]"))).toEqual([{ type: "link", link: "Note#Titre", display: "alias" }]);
    expect(links(parseWikilinks("[[#Titre]]"))).toEqual([{ type: "link", link: "#Titre", display: "Titre" }]);
  });

  it("reconnaît plusieurs liens sur une ligne", () => {
    const segs = parseWikilinks("[[A]] et [[B|bé]], puis [[C#x]]");
    expect(links(segs).map((s) => s.type === "link" && s.link)).toEqual(["A", "B", "C#x"]);
    expect(shown(segs)).toBe("A et bé, puis C > x");
  });

  it("laisse en texte des crochets non fermés", () => {
    expect(parseWikilinks("Début [[Note sans fin")).toEqual([{ type: "text", text: "Début [[Note sans fin" }]);
    expect(parseWikilinks("fin]] seule")).toEqual([{ type: "text", text: "fin]] seule" }]);
  });

  it("ne fait pas traverser un saut de ligne à un lien", () => {
    const segs = parseWikilinks("[[Début\nfin]] puis [[Vrai]]");
    expect(links(segs)).toEqual([{ type: "link", link: "Vrai", display: "Vrai" }]);
    expect(shown(segs)).toBe("[[Début\nfin]] puis Vrai");
  });

  it("laisse en texte un lien vide", () => {
    expect(parseWikilinks("a [[]] b")).toEqual([{ type: "text", text: "a [[]] b" }]);
    expect(parseWikilinks("[[ |alias]]")).toEqual([{ type: "text", text: "[[ |alias]]" }]);
  });

  it("prend le dernier [[ ouvert avant la fermeture", () => {
    const segs = parseWikilinks("[[a [[b]]");
    expect(links(segs)).toEqual([{ type: "link", link: "b", display: "b" }]);
    expect(shown(segs)).toBe("[[a b");
  });

  it("laisse les intégrations ![[…]] et les liens Markdown en texte", () => {
    expect(parseWikilinks("![[image.png]]")).toEqual([{ type: "text", text: "![[image.png]]" }]);
    expect(parseWikilinks("[texte](note.md)")).toEqual([{ type: "text", text: "[texte](note.md)" }]);
  });

  it("retire les espaces autour de la cible et de l'alias", () => {
    expect(links(parseWikilinks("[[ Note | alias ]]"))).toEqual([{ type: "link", link: "Note", display: "alias" }]);
  });

  it("préserve à l'identique le texte autour des liens, sauts de ligne et espaces compris", () => {
    const text = "  Premier paragraphe\n\n- puce [[A]]  \n\tfin [[B|b]]\n";
    expect(shown(parseWikilinks(text))).toBe("  Premier paragraphe\n\n- puce A  \n\tfin b\n");
  });
});

describe("extractLinks", () => {
  it("renvoie les cibles uniques, sans titre ni alias", () => {
    expect(extractLinks("[[A]] [[B#t]] [[A|a]] [[#local]] [[]] [[C|c]]")).toEqual(["A", "B", "C"]);
  });

  it("renvoie une liste vide sans lien", () => {
    expect(extractLinks("rien ici")).toEqual([]);
  });
});
