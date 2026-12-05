import { describe, expect, it } from "vitest";
import { type FuzzyHit, insertLink, linkQueryAt, rankNotes } from "../src/linkQuery";

/** Recherche floue de test : sous-suite sans casse ; score = -(étendue de la correspondance). */
function fuzzy(query: string) {
  const q = query.toLowerCase().replace(/\s+/g, "");
  return (text: string): FuzzyHit | null => {
    const t = text.toLowerCase();
    let i = 0;
    let first = -1;
    let last = -1;
    for (let j = 0; j < t.length && i < q.length; j++) {
      if (t[j] !== q[i]) continue;
      if (first < 0) first = j;
      last = j;
      i++;
    }
    if (i < q.length) return null;
    return { score: first < 0 ? 0 : -(last - first), matches: first < 0 ? [] : [[first, last + 1]] };
  };
}

interface Note {
  name: string;
  folder: string;
}
const name = (n: Note) => n.name;
const path = (n: Note) => (n.folder ? `${n.folder}/${n.name}` : n.name);

/** Requête au curseur placé à la fin du texte. */
const atEnd = (text: string) => linkQueryAt(text, text.length);

describe("linkQueryAt", () => {
  it("reconnaît un [[ en début de texte", () => {
    expect(atEnd("[[Not")).toEqual({ from: 0, query: "Not" });
  });

  it("reconnaît un [[ au milieu du texte", () => {
    expect(atEnd("Voir [[Lec")).toEqual({ from: 5, query: "Lec" });
  });

  it("renvoie une requête vide juste après [[", () => {
    expect(atEnd("Voir [[")).toEqual({ from: 5, query: "" });
  });

  it("garde les espaces de la requête", () => {
    expect(atEnd("[[Note de lec")).toEqual({ from: 0, query: "Note de lec" });
  });

  it("ne propose rien sans [[", () => {
    expect(atEnd("Un texte [ simple")).toBeNull();
    expect(atEnd("")).toBeNull();
  });

  it("ne propose rien après un lien déjà fermé", () => {
    expect(atEnd("Voir [[Note]] et")).toBeNull();
    expect(atEnd("Voir [[Note]]")).toBeNull();
  });

  it("ne propose rien si un saut de ligne sépare [[ du curseur", () => {
    expect(atEnd("[[Note\nsuite")).toBeNull();
    expect(atEnd("[[\n")).toBeNull();
  });

  it("prend le dernier [[ quand deux liens sont sur la ligne", () => {
    expect(atEnd("[[A]] et [[B")).toEqual({ from: 9, query: "B" });
  });

  it("lit la requête jusqu'au curseur, pas au-delà", () => {
    const text = "[[Note]] et [[Lecture]]";
    // curseur entre « Lec » et « ture »
    expect(linkQueryAt(text, 17)).toEqual({ from: 12, query: "Lec" });
    // curseur dans le premier lien, avant « ote »
    expect(linkQueryAt(text, 3)).toEqual({ from: 0, query: "N" });
  });

  it("ne propose rien pour un alias ou un titre", () => {
    expect(atEnd("[[Note|ali")).toBeNull();
    expect(atEnd("[[Note#Tit")).toBeNull();
    expect(atEnd("[[#Tit")).toBeNull();
  });

  it("ne propose rien pour une intégration ![[", () => {
    expect(atEnd("![[ima")).toBeNull();
    expect(atEnd("Voir ![[")).toBeNull();
  });

  it("borne le curseur à la longueur du texte", () => {
    expect(linkQueryAt("[[A", 99)).toEqual({ from: 0, query: "A" });
    expect(linkQueryAt("[[A", -1)).toBeNull();
  });
});

describe("insertLink", () => {
  it("remplace la requête par le lien et place le curseur après ]]", () => {
    expect(insertLink("[[Not", 0, 5, "Note")).toEqual({ text: "[[Note]]", cursor: 8 });
  });

  it("insère au milieu du texte en gardant la suite", () => {
    const text = "Voir [[Lec et la suite";
    expect(insertLink(text, 5, 10, "Lecture")).toEqual({ text: "Voir [[Lecture]] et la suite", cursor: 16 });
  });

  it("insère après une requête vide", () => {
    expect(insertLink("Voir [[", 5, 7, "Note")).toEqual({ text: "Voir [[Note]]", cursor: 13 });
  });

  it("ne double pas un ]] déjà présent juste après le curseur", () => {
    expect(insertLink("Voir [[Lec]] ici", 5, 10, "Lecture")).toEqual({ text: "Voir [[Lecture]] ici", cursor: 16 });
    expect(insertLink("[[]]", 0, 2, "Note")).toEqual({ text: "[[Note]]", cursor: 8 });
  });

  it("garde un ]] qui n'est pas juste après le curseur", () => {
    expect(insertLink("[[A x]]", 0, 3, "Alpha")).toEqual({ text: "[[Alpha]] x]]", cursor: 9 });
  });

  it("insère un lien avec chemin tel quel", () => {
    expect(insertLink("[[no", 0, 4, "dossier/Note")).toEqual({ text: "[[dossier/Note]]", cursor: 16 });
  });

  it("s'enchaîne avec linkQueryAt : plus de requête après l'insertion", () => {
    const text = "[[A]] et [[B";
    const q = linkQueryAt(text, text.length);
    if (!q) throw new Error("requête attendue");
    const r = insertLink(text, q.from, text.length, "Beta");
    expect(r.text).toBe("[[A]] et [[Beta]]");
    expect(linkQueryAt(r.text, r.cursor)).toBeNull();
  });
});

describe("rankNotes", () => {
  const notes: Note[] = [
    { name: "Lecture lente", folder: "" },
    { name: "Lecture", folder: "Notes" },
    { name: "Bachelard", folder: "Lectures/Philo" },
    { name: "Index", folder: "" },
  ];

  it("classe par nom avant chemin, puis par score et longueur", () => {
    const r = rankNotes(notes, name, path, fuzzy("lec"), 20);
    expect(r.top.map((h) => [h.item.name, h.tier])).toEqual([
      ["Lecture", 0],
      ["Lecture lente", 0],
      ["Bachelard", 1],
    ]);
  });

  it("fait un seul appel de recherche par note, et garde les notes retenues dans l'ordre reçu", () => {
    const r = rankNotes(notes, name, path, fuzzy("lec"), 20);
    expect(r.calls).toBe(4);
    expect(r.matched.map((n) => n.name)).toEqual(["Lecture lente", "Lecture", "Bachelard"]);
  });

  it("rapporte au nom les plages d'une correspondance tenue dans le nom", () => {
    const r = rankNotes([{ name: "Lecture", folder: "Notes" }], name, path, fuzzy("ure"), 20);
    expect(r.top[0].tier).toBe(0);
    expect(r.top[0].matches).toEqual([[4, 7]]);
  });

  it("met au rang 1, sans plages, une correspondance qui déborde sur le dossier", () => {
    const r = rankNotes([{ name: "Bachelard", folder: "Philo" }], name, path, fuzzy("phba"), 20);
    expect(r.top[0].tier).toBe(1);
    expect(r.top[0].matches).toEqual([]);
  });

  it("borne le nombre de résultats", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Note ${i}`, folder: "" }));
    expect(rankNotes(many, name, path, fuzzy("note"), 20).top).toHaveLength(20);
  });

  it("ne garde rien quand rien ne correspond", () => {
    const r = rankNotes(notes, name, path, fuzzy("zzz"), 20);
    expect(r.top).toEqual([]);
    expect(r.matched).toEqual([]);
  });

  it("une requête prolongée, cherchée parmi les notes retenues, donne le même classement que sur tout le coffre", () => {
    const first = rankNotes(notes, name, path, fuzzy("le"), 20);
    const narrowed = rankNotes(first.matched, name, path, fuzzy("lect"), 20);
    const full = rankNotes(notes, name, path, fuzzy("lect"), 20);
    expect(narrowed.top).toEqual(full.top);
  });
});
