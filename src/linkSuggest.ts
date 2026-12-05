import { App, prepareFuzzySearch, renderMatches, TFile } from "obsidian";
import { insertLink, linkQueryAt, rankNotes, type LinkQuery, type RankedNote } from "./linkQuery";
import { setComposerText, type ComposerSuggest } from "./ui";
import { t } from "./i18n";

/** Nombre de notes proposées au plus. */
const LIMIT = 20;
/** Attente (ms) après la dernière frappe avant de chercher : une rafale de frappes ne lance qu'une recherche. */
const DELAY = 60;

let lists = 0; // identifiants uniques des listes et de leurs options (aria-controls, aria-activedescendant)

/** Texte cherché pour une note : son chemin sans l'extension, qui finit par son nom. */
function searchText(f: TFile): string {
  const ext = `.${f.extension}`;
  return f.path.endsWith(ext) ? f.path.slice(0, -ext.length) : f.path;
}

/**
 * Propose les notes du coffre quand on tape `[[` dans la zone de saisie d'un commentaire. `AbstractInputSuggest`
 * n'accepte pas de `textarea` : la liste est faite ici, placée dans le flux juste après la zone (entre elle et la
 * barre Annuler/Enregistrer), avec les classes `suggestion`/`suggestion-item` d'Obsidian. Elle fait partie du
 * compositeur : quand le panneau garde celui-ci d'un rendu à l'autre, elle reste ouverte avec sa sélection.
 *
 * Les écouteurs sont posés sur la zone et sur la liste, et disparaissent avec elles ; la seule chose différée, la
 * minuterie de recherche, est annulée par `close()`.
 */
export function attachLinkSuggest(app: App, area: HTMLTextAreaElement, sourcePath: string): ComposerSuggest {
  const id = `ma-suggest-${++lists}`;
  let box: HTMLElement | null = null; // la liste, présente seulement quand elle est ouverte
  let query: LinkQuery | null = null; // requête affichée (ou en attente de recherche)
  let dismissed = -1; // position du `[[` dont la liste a été fermée par Échap, jusqu'à la frappe suivante
  let files: TFile[] = []; // notes du coffre, lues à l'ouverture
  let prev: { query: string; matched: TFile[] } | null = null; // dernière recherche, pour restreindre la suivante
  let results: TFile[] = [];
  let rows: HTMLElement[] = [];
  let selected = 0;
  let timer: number | null = null;
  let pressing = false; // pointeur enfoncé sur la liste : la perte de focus qui en résulterait ne la ferme pas

  const clearTimer = () => {
    if (timer === null) return;
    area.win.clearTimeout(timer);
    timer = null;
  };

  const close = () => {
    clearTimer();
    query = null;
    prev = null;
    files = [];
    results = [];
    rows = [];
    pressing = false;
    box?.remove();
    box = null;
    area.removeAttribute("aria-controls");
    area.removeAttribute("aria-activedescendant");
  };

  const open = () => {
    files = app.vault.getMarkdownFiles();
    prev = null;
    box = area.parentElement?.createDiv({ cls: "ma-suggest", attr: { id, role: "listbox", "aria-label": t("suggestLabel") } }) ?? null;
    if (!box) return;
    area.after(box);
    // Le focus doit rester dans la zone : la liste ne le prend ni à la souris ni au doigt.
    box.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pressing = true;
    });
    box.addEventListener("mousedown", (e) => e.preventDefault());
    box.addEventListener("pointerup", () => (pressing = false));
    // Un appui devenu défilement : si la zone a malgré tout perdu le focus, la liste n'a plus lieu d'être.
    box.addEventListener("pointercancel", () => {
      pressing = false;
      if (area.doc.activeElement !== area) close();
    });
    area.setAttr("aria-controls", id);
  };

  /** Notes proposées pour une requête vide : les dernières ouvertes, sinon les premières par ordre alphabétique. */
  const recent = (): TFile[] => {
    const out: TFile[] = [];
    for (const p of app.workspace.getLastOpenFiles()) {
      const f = app.vault.getFileByPath(p);
      if (f && f.extension === "md") out.push(f);
    }
    if (out.length) return out.slice(0, LIMIT);
    return [...files].sort((a, b) => a.path.localeCompare(b.path)).slice(0, LIMIT);
  };

  const search = () => {
    clearTimer();
    if (!query || !box) return;
    const q = query.query.trim();
    let ranked: RankedNote<TFile>[];
    if (!q) {
      ranked = recent().map((item) => ({ item, tier: 0, score: 0, matches: [] }));
      prev = null;
    } else {
      // Une requête qui prolonge la précédente ne peut retenir que des notes déjà retenues.
      const pool = prev && q.startsWith(prev.query) ? prev.matched : files;
      const fuzzy = prepareFuzzySearch(q);
      // Un appel de recherche floue par note du lot : au plus le nombre de notes du coffre pour le premier
      // caractère cherché, puis seulement les notes encore retenues (voir rankNotes).
      const r = rankNotes(pool, (f) => f.basename, searchText, fuzzy, LIMIT);
      prev = { query: q, matched: r.matched };
      ranked = r.top;
    }
    const keep = results[selected];
    results = ranked.map((r) => r.item);
    const again = keep ? results.indexOf(keep) : -1;
    selected = again >= 0 ? again : 0;
    draw(ranked);
  };

  const draw = (ranked: RankedNote<TFile>[]) => {
    if (!box) return;
    box.empty();
    rows = [];
    const list = box.createDiv({ cls: "suggestion" });
    if (!ranked.length) {
      list.createDiv({ cls: "suggestion-empty ma-suggest-empty", text: t("suggestNoNote") });
      area.removeAttribute("aria-activedescendant");
      return;
    }
    ranked.forEach((r, i) => {
      const f = r.item;
      const row = list.createDiv({ cls: "suggestion-item mod-complex", attr: { id: `${id}-${i}`, role: "option" } });
      const content = row.createDiv({ cls: "suggestion-content" });
      const title = content.createDiv({ cls: "suggestion-title" });
      // Les noms de notes sont des données de l'utilisateur : renderMatches les écrit en nœuds texte.
      if (r.tier === 0 && r.matches.length) renderMatches(title, f.basename, r.matches);
      else title.setText(f.basename);
      const folder = f.parent && !f.parent.isRoot() ? f.parent.path : "";
      if (folder) content.createDiv({ cls: "suggestion-note", text: folder });
      row.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse" && selected !== i) select(i, false);
      });
      row.addEventListener("click", (e) => {
        e.preventDefault();
        choose(i);
      });
      rows.push(row);
    });
    select(selected, true);
  };

  const select = (i: number, reveal: boolean) => {
    if (!rows.length) return;
    selected = ((i % rows.length) + rows.length) % rows.length;
    rows.forEach((row, j) => {
      row.toggleClass("is-selected", j === selected);
      row.setAttr("aria-selected", j === selected ? "true" : "false");
    });
    area.setAttr("aria-activedescendant", `${id}-${selected}`);
    if (reveal) rows[selected].scrollIntoView({ block: "nearest" });
  };

  const choose = (i: number) => {
    const file = results[i];
    const q = linkQueryAt(area.value, area.selectionStart);
    if (!file || !q || area.selectionStart !== area.selectionEnd) return close();
    const linktext = app.metadataCache.fileToLinktext(file, sourcePath, true);
    const r = insertLink(area.value, q.from, area.selectionStart, linktext);
    close();
    if (area.doc.activeElement !== area) area.focus({ preventScroll: true });
    // setComposerText émet « input » : brouillon, curseur et hauteur suivent ; la requête n'existe plus, la liste reste fermée.
    setComposerText(area, r.text, r.cursor);
  };

  /** Suit le texte et le curseur : ouvre, met à jour ou ferme la liste. */
  const update = () => {
    const q = area.selectionStart === area.selectionEnd ? linkQueryAt(area.value, area.selectionStart) : null;
    if (!q) {
      dismissed = -1;
      if (box) close();
      return;
    }
    if (q.from === dismissed) return;
    if (query && box && query.from === q.from && query.query === q.query) return;
    const first = !box;
    if (first) open();
    query = q;
    clearTimer();
    // À l'ouverture, la liste s'affiche aussitôt ; ensuite, la recherche attend la fin de la rafale de frappes.
    if (first) search();
    else timer = area.win.setTimeout(search, DELAY);
  };

  area.setAttr("aria-autocomplete", "list");
  // Après Échap, la liste reste fermée tant qu'on ne fait que déplacer le curseur ; une frappe la rouvre.
  area.addEventListener("input", () => {
    dismissed = -1;
    update();
  });
  area.addEventListener("keyup", update);
  area.addEventListener("click", update);
  area.addEventListener("blur", () => {
    if (!pressing && box) close();
  });

  const handleKey = (e: KeyboardEvent): boolean => {
    if (!box || e.isComposing) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false; // Ctrl/Cmd+Entrée reste l'enregistrement
    if (e.key === "Escape") {
      e.preventDefault();
      dismissed = query?.from ?? -1;
      close();
      return true;
    }
    // Une recherche en attente est faite tout de suite : la touche agit sur la liste à jour.
    if (timer !== null) search();
    if (!rows.length) return false; // « Aucune note trouvée » : les touches gardent leur effet habituel
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      select(selected + (e.key === "ArrowDown" ? 1 : -1), true);
      return true;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
      e.preventDefault();
      choose(selected);
      return true;
    }
    return false;
  };

  return { handleKey, close };
}
