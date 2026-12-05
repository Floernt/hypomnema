import { App, getLinkpath, HoverParent, Keymap } from "obsidian";
import { parseWikilinks } from "./wikilinks";

/** Identifiant de la source d'aperçu au survol, déclarée par registerHoverLinkSource dans main.ts. */
export const HOVER_SOURCE = "hypomnema";

/** Ce qu'il faut pour rendre les liens d'un commentaire : l'application, la note qui les contient, le porteur de l'aperçu. */
export interface LinkContext {
  app: App;
  sourcePath: string;
  hoverParent?: HoverParent | null;
}

/** Le lien mène-t-il à une note existante ? Un lien vers un titre de la note elle-même ([[#Titre]]) est résolu. */
export function isResolved(app: App, link: string, sourcePath: string): boolean {
  const path = getLinkpath(link);
  return !path || !!app.metadataCache.getFirstLinkpathDest(path, sourcePath);
}

/**
 * Écrit le texte d'un commentaire dans `el`, ses liens [[…]] rendus cliquables. Le texte est de la saisie
 * utilisateur : il n'entre dans le DOM que par nœuds texte et createEl, jamais comme HTML.
 */
export function renderText(el: HTMLElement, text: string, ctx: LinkContext): void {
  for (const s of parseWikilinks(text)) {
    if (s.type === "text") {
      el.appendText(s.text);
      continue;
    }
    // Mêmes attributs que les liens internes rendus par Obsidian.
    const a = el.createEl("a", {
      cls: isResolved(ctx.app, s.link, ctx.sourcePath) ? "internal-link" : "internal-link is-unresolved",
      text: s.display,
      href: s.link,
      attr: { "data-href": s.link, target: "_blank", rel: "noopener nofollow" },
    });
    const open = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation(); // ni ouverture du fil, ni révélation du passage
      void ctx.app.workspace.openLinkText(s.link, ctx.sourcePath, Keymap.isModEvent(e));
    };
    a.addEventListener("click", open);
    a.addEventListener("auxclick", (e) => {
      if (e.button === 1) open(e);
    });
    // La note de marge s'ouvre au « mousedown » : le lien le garde pour lui (et évite le défilement du clic milieu).
    a.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    hoverPreview(a, s.link, ctx);
  }
}

/**
 * Aperçu au survol, par le module « Aperçu de page ». La charge utile de l'événement « hover-link » n'est pas
 * documentée : elle reprend celle qu'emploient Obsidian et les autres modules. Tout est isolé ici ; retirer
 * cette fonction (et registerHoverLinkSource dans main.ts) ne casse rien d'autre.
 */
function hoverPreview(a: HTMLElement, link: string, ctx: LinkContext) {
  const hoverParent = ctx.hoverParent;
  if (!hoverParent) return;
  a.addEventListener("mouseover", (event) => {
    ctx.app.workspace.trigger("hover-link", {
      event,
      source: HOVER_SOURCE,
      hoverParent,
      targetEl: a,
      linktext: link,
      sourcePath: ctx.sourcePath,
    });
  });
}
