import { type HoverPopover, ItemView, MarkdownView, Scope, WorkspaceLeaf } from "obsidian";
import { parse, type Thread } from "./syntax";
import type { LinkContext } from "./linkRender";
import { ComposeRequest, type ComposerSuggest, fitComposer, renderComposer, renderThread, ThreadHandlers } from "./ui";
import { attachLinkSuggest } from "./linkSuggest";
import type Hypomnema from "./main";
import { categoryClass, type Category } from "./settings";
import { t } from "./i18n";
import { centerTop, visibleBox } from "./panelScroll";

export const PANEL_VIEW = "hypomnema-panel";

/** Durée (ms) pendant laquelle le centrage d'ouverture peut être repris : redessin, clavier mobile. */
const CENTER_WINDOW = 1000;

/** Liste des commentaires de la note active, dans l'ordre du texte ; on y lit, rédige, répond et navigue. */
export class CommentsPanel extends ItemView {
  private target: MarkdownView | null = null;
  private targetPath: string | null = null;
  private active: string | null = null;
  private editing: ComposeRequest | null = null;
  private draft: { text: string; tag?: string; cursor?: number } = { text: "" };
  private focusComposer = false; // le focus ne va au compositeur qu'à son ouverture, pas à chaque rafraîchissement
  // Obsidian capte Ctrl/Cmd+Entrée au niveau de la fenêtre, avant la zone de saisie : tant qu'elle a le focus,
  // ce raccourci passe par une portée clavier poussée en tête.
  private keys: Scope;
  private keysPushed = false;
  private kept: Kept | null = null; // fil qui porte le compositeur, gardé tant que la saisie ne change pas
  // Liste [[ du compositeur : elle en fait partie et survit avec lui aux redessins ; fermée quand il disparaît.
  private suggest: ComposerSuggest | null = null;
  private renderedPath: string | null = null; // note du dernier rendu : le défilement n'est restauré que dans la même note
  private focusTimer: number | null = null;
  // Centrage de la zone de saisie : demandé à l'ouverture (compose), fait une fois après le focus. Jusqu'à
  // centerUntil, un redessin qui interromprait le défilement en douceur le reprend ; au-delà, plus rien ne recentre.
  private pendingCenter = false;
  private centerUntil = 0;
  private viewportOff: (() => void) | null = null; // écouteur à usage unique du viewport visuel (clavier mobile)
  /** Aperçu au survol d'un lien de commentaire : le panneau en est le porteur (HoverParent). */
  hoverPopover: HoverPopover | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: Hypomnema) {
    super(leaf);
    this.keys = new Scope(this.app.scope);
    this.keys.register(["Mod"], "Enter", () => {
      void this.saveDraft();
      return false;
    });
    this.contentEl.addEventListener("focusin", (e) => {
      if (e.target instanceof HTMLTextAreaElement) this.pushKeys();
    });
    this.contentEl.addEventListener("focusout", (e) => {
      if (!(e.relatedTarget instanceof HTMLTextAreaElement && this.contentEl.contains(e.relatedTarget))) this.popKeys();
    });
    // L'utilisateur fait défiler le panneau lui-même : le centrage en cours n'est plus repris.
    const stopCentering = () => (this.centerUntil = 0);
    this.contentEl.addEventListener("wheel", stopCentering, { passive: true });
    this.contentEl.addEventListener("touchmove", stopCentering, { passive: true });
    this.register(() => this.disarmViewport());
  }

  private pushKeys() {
    if (this.keysPushed) return;
    this.app.keymap.pushScope(this.keys);
    this.keysPushed = true;
  }

  private popKeys() {
    if (!this.keysPushed) return;
    this.app.keymap.popScope(this.keys);
    this.keysPushed = false;
  }

  getViewType() {
    return PANEL_VIEW;
  }
  getDisplayText() {
    return t("panelTitle");
  }
  getIcon() {
    return "message-square";
  }

  async onOpen() {
    // Un onglet de barre latérale n'est chargé qu'à son premier affichage : on reprend alors la note courante.
    const recent = this.app.workspace.getMostRecentLeaf()?.view;
    this.setTarget(recent instanceof MarkdownView ? recent : null);
  }

  async onClose() {
    this.clearFocusTimer();
    this.disarmViewport();
    this.pendingCenter = false;
    this.centerUntil = 0;
    this.popKeys();
    this.abandonDraft();
    this.contentEl.removeClass("is-composing");
    this.kept = null;
    this.closeSuggest();
  }

  /** Ne se met à jour que si la vue ou la note suivie a changé (appelé à chaque changement de disposition). */
  follow(view: MarkdownView | null) {
    const v = view ?? this.target;
    if (v && (v !== this.target || v.file?.path !== this.targetPath)) this.setTarget(v);
  }

  /** Le panneau suit la dernière note Markdown active (cliquer dans le panneau ne la lui fait pas perdre). */
  setTarget(view: MarkdownView | null) {
    // Obsidian réutilise la même vue quand on ouvre une autre note dans l'onglet : on suit donc aussi le fichier.
    const path = view?.file?.path ?? null;
    if (view && (view !== this.target || path !== this.targetPath)) {
      this.abandonDraft();
      this.target = view;
      this.targetPath = path;
      this.active = null;
    }
    this.render();
  }

  /** Met en avant un fil (après un clic sur son passage dans la note) et le fait défiler jusqu'à lui. */
  focusThread(view: MarkdownView, id: string) {
    this.setTarget(view);
    this.active = id;
    this.render();
    this.scrollTo(id);
  }

  /** Ouvre la rédaction (nouveau commentaire, modification ou réponse) directement dans le panneau. */
  compose(view: MarkdownView, req: ComposeRequest) {
    this.setTarget(view);
    this.abandonDraft();
    const t = this.plugin.actions.thread(view, req.id);
    const entry = req.mode === "edit" ? (req.id.includes(".") ? t?.replies.find((r) => r.id === req.id) : t?.root) : undefined;
    this.editing = req;
    this.active = req.id.split(".")[0];
    this.draft = { text: entry?.text ?? req.text ?? "", tag: req.mode === "reply" ? undefined : (t?.root.tag ?? req.tag), cursor: req.cursor };
    this.focusComposer = true;
    this.pendingCenter = true; // fait après le focus, voir render()
    this.render();
  }

  private scrollTo(id: string) {
    this.contentEl.querySelector<HTMLElement>(`[data-ma-thread="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /** Annule le brouillon en cours, dans la note où il a été ouvert (même si l'onglet affiche désormais une autre note). */
  private abandonDraft() {
    const req = this.editing;
    this.editing = null;
    if (!req || !this.target || !this.targetPath) return;
    if (this.target.file?.path === this.targetPath) this.plugin.actions.cancel(this.target, req);
    else void this.plugin.actions.cancelInFile(this.targetPath, req);
  }

  private async saveDraft() {
    const view = this.target;
    if (!view || !this.editing) return;
    const ok = await this.plugin.actions.save(view, this.editing, this.draft.text, this.draft.tag);
    if (!ok) return;
    this.editing = null;
    this.render();
    this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
  }

  private cancelDraft() {
    const view = this.target;
    this.abandonDraft();
    this.render();
    if (view) this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
  }

  /**
   * Redessine le panneau. Tant que la saisie en cours est la même (même objet `editing`, même note, mêmes
   * catégories) et que son fil existe encore, l'élément qui porte le compositeur est conservé tel quel, sans
   * jamais être détaché du DOM (un détachement lui ferait perdre le focus) : le reste est reconstruit autour.
   * Quand la saisie commence, change de cible ou se termine, tout est reconstruit.
   */
  render() {
    const el = this.contentEl;
    el.addClass("ma-panel");
    // Tant qu'une saisie est ouverte, une réserve en bas du panneau permet de remonter un fil de fin de liste
    // jusqu'au milieu ; elle disparaît à l'enregistrement, à l'annulation et à l'abandon (editing remis à null).
    el.toggleClass("is-composing", !!this.editing);
    const top = el.scrollTop;
    const view = this.target;
    const file = view?.file;
    const sameNote = !!file && file.path === this.renderedPath;
    this.renderedPath = file?.path ?? null;
    const restoreScroll = () => {
      if (sameNote) el.scrollTop = top;
    };
    if (!view || !file) {
      this.fullReset();
      el.createDiv({ cls: "ma-empty", text: t("panelNoNote") });
      return;
    }
    const threads = parse(view.editor.getValue()).threads;
    if (!threads.length) {
      this.fullReset();
      el.createDiv({ cls: "ma-panel-title", text: file.basename });
      el.createDiv({ cls: "ma-empty", text: t("panelEmpty") });
      restoreScroll();
      return;
    }

    const categories = this.plugin.settings.categories;
    const catKey = JSON.stringify(categories);
    const editing = this.editing;
    const k = this.kept;
    const editedThread = editing ? threads.find((th) => th.id === editing.id.split(".")[0]) : undefined;
    const keep =
      k && editing && editedThread && k.editing === editing && k.path === file.path && k.categories === catKey &&
      k.item.parentElement === el && k.composer.parentElement === k.item && hostsComposer(editedThread, editing)
        ? k
        : null;

    // Redessiner retire la zone de saisie sans événement « focusout » : on note si elle avait le focus pour le lui rendre.
    const typing = !keep && el.contains(el.doc.activeElement) && el.doc.activeElement instanceof HTMLTextAreaElement;
    if (keep) {
      for (const child of Array.from(el.children)) if (child !== keep.item) child.remove();
    } else {
      this.kept = null;
      this.closeSuggest();
      el.empty();
    }

    // Les nœuds qui précèdent le fil conservé s'insèrent avant lui, les suivants à la fin.
    let before: HTMLElement | null = keep?.item ?? null;
    const add = (o: DomElementInfo) => {
      const n = el.createDiv(o);
      if (before) before.before(n);
      return n;
    };

    const handlers: ThreadHandlers = {
      onReply: (id) => this.compose(view, { mode: "reply", id }),
      onEdit: (id) => this.compose(view, { mode: "edit", id }),
      onDelete: (id) => this.plugin.actions.delete(view, id),
    };
    const links: LinkContext = { app: this.app, sourcePath: file.path, hoverParent: this };
    let area: HTMLTextAreaElement | null = null;
    const composer = (parent: HTMLElement, withCategory: boolean) => {
      if (!editing) return;
      const a = renderComposer(parent, {
        request: editing,
        categories,
        withCategory,
        draft: this.draft,
        onSave: () => void this.saveDraft(),
        onCancel: () => this.cancelDraft(),
        fit: (x) => this.fitArea(x),
        attachSuggest: (x) => (this.suggest = attachLinkSuggest(this.app, x, file.path)),
      });
      area = a;
      if (a.parentElement) this.kept = { item: parent, composer: a.parentElement, editing, path: file.path, categories: catKey };
    };

    let refilled = !keep;
    const item = (th: Thread) => {
      if (keep && th.id === keep.item.dataset.maThread) {
        before = null;
        refilled = this.refill(keep, th, handlers, categories, links);
        return;
      }
      const it = add({ cls: "ma-panel-item", attr: { "data-ma-thread": th.id } });
      this.decorate(it, th, categories);
      renderThread(it, th, handlers, { quote: true, categories, links, composer, editing });
      this.listen(it);
    };

    add({ cls: "ma-panel-title", text: file.basename });
    const orphans = threads.filter((th) => !th.anchor);
    for (const th of threads) if (th.anchor) item(th);
    if (orphans.length) {
      add({ cls: "ma-orphans-title", text: t("orphans", { n: orphans.length }) });
      for (const th of orphans) item(th);
    }
    if (!refilled) {
      // Le compositeur n'a pas retrouvé sa place dans le fil : on reconstruit tout.
      this.kept = null;
      this.render();
      return;
    }
    // Hauteur de la zone une fois tout le panneau en place (une barre de défilement apparue change sa largeur).
    this.fitArea();
    restoreScroll();
    if (keep) {
      // La zone de saisie n'a pas bougé : focus, curseur et défilement interne sont intacts. Si ce redessin tombe
      // pendant le centrage d'ouverture, restoreScroll vient de l'interrompre : on le reprend depuis là.
      if (Date.now() < this.centerUntil) this.center();
      return;
    }

    const toFocus = area as HTMLTextAreaElement | null;
    if (toFocus && (this.focusComposer || typing)) {
      this.focusComposer = false;
      this.clearFocusTimer();
      // Le focus vient après le rendu et la restauration du défilement ; il ne fait pas défiler le panneau
      // (preventScroll), c'est le centrage qui s'en charge, une seule fois, à l'ouverture.
      this.focusTimer = el.win.setTimeout(() => {
        this.focusTimer = null;
        toFocus.focus({ preventScroll: true });
        const at = Math.min(this.draft.cursor ?? toFocus.value.length, toFocus.value.length);
        toFocus.setSelectionRange(at, at);
        if (this.pendingCenter) {
          this.pendingCenter = false;
          this.centerUntil = Date.now() + CENTER_WINDOW;
          this.center();
          this.armViewport();
        }
      }, 0);
    } else if (!toFocus) {
      this.pendingCenter = false;
      this.popKeys();
    }
  }

  /** Partie visible du panneau : au-dessus du clavier virtuel sur mobile (viewport visuel). */
  private visible() {
    const r = this.contentEl.getBoundingClientRect();
    const vv = this.contentEl.win.visualViewport;
    return visibleBox(r, vv ? { offsetTop: vv.offsetTop, height: vv.height } : null);
  }

  /** Fait défiler le panneau pour placer le compositeur au milieu de sa partie visible. */
  private center() {
    const el = this.contentEl;
    const composer = this.kept?.composer;
    if (!composer?.isConnected || composer.offsetParent === null) return;
    const box = this.visible();
    const c = composer.getBoundingClientRect();
    const top = centerTop({
      scrollTop: el.scrollTop,
      boxTop: box.top,
      boxHeight: box.height,
      elTop: c.top,
      elHeight: c.height,
      maxScroll: el.scrollHeight - el.clientHeight,
    });
    if (Math.abs(top - el.scrollTop) < 1) return;
    const reduced = el.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  }

  /**
   * Sur mobile, le clavier monte après le focus et réduit la partie visible : au premier redimensionnement du
   * viewport visuel dans la seconde qui suit, la zone est réajustée et recentrée, une fois. `registerDomEvent`
   * n'accepte pas `VisualViewport` : l'écouteur est posé à la main et retiré après usage, à l'expiration, à la
   * fermeture de la vue (onClose) et au déchargement (register, dans le constructeur).
   */
  private armViewport() {
    this.disarmViewport();
    const win = this.contentEl.win;
    const vv = win.visualViewport;
    if (!vv) return;
    const onResize = () => {
      this.disarmViewport();
      this.fitArea();
      this.centerUntil = Date.now() + CENTER_WINDOW;
      this.center();
    };
    vv.addEventListener("resize", onResize);
    const timer = win.setTimeout(() => this.disarmViewport(), CENTER_WINDOW);
    this.viewportOff = () => {
      vv.removeEventListener("resize", onResize);
      win.clearTimeout(timer);
    };
  }

  private disarmViewport() {
    const off = this.viewportOff;
    this.viewportOff = null;
    off?.();
  }

  /** Classes d'un élément de fil : orphelin, catégorie, fil actif. */
  private decorate(item: HTMLElement, th: Thread, categories: Category[]) {
    item.className = th.anchor ? "ma-panel-item" : "ma-panel-item is-orphan";
    if (!th.anchor) return;
    const cls = categoryClass(categories, th.root.tag);
    if (cls) item.addClass(cls);
    item.toggleClass("is-active", th.id === this.active);
  }

  /**
   * Remet à jour le fil conservé (citation, classes, autres entrées) sans toucher au compositeur : tout le reste
   * est retiré, puis redessiné autour de lui. Renvoie faux si le compositeur n'a pas trouvé sa place.
   */
  private refill(keep: Kept, th: Thread, handlers: ThreadHandlers, categories: Category[], links: LinkContext): boolean {
    const { item, composer } = keep;
    this.decorate(item, th, categories);
    for (const child of Array.from(item.children)) if (child !== composer) child.remove();
    let placed = false;
    // renderThread ajoute ses nœuds à la fin de l'élément ; à l'emplacement du compositeur, ceux déjà ajoutés
    // passent devant lui, et les suivants restent derrière.
    const slot = (parent: HTMLElement) => {
      placed = true;
      for (const child of Array.from(parent.children)) if (child !== composer) composer.before(child);
    };
    renderThread(item, th, handlers, { quote: true, categories, links, composer: slot, editing: keep.editing });
    return placed;
  }

  /** Clic sur un fil : le relit au moment du clic, pour ne pas révéler des positions périmées. */
  private listen(item: HTMLElement) {
    item.addEventListener("click", () => {
      const view = this.target;
      const id = item.dataset.maThread;
      if (!view || !id) return;
      const th = this.plugin.actions.thread(view, id);
      if (!th?.anchor) return; // orphelin : rien à révéler dans la note
      this.active = th.id;
      this.contentEl.querySelectorAll(".ma-panel-item").forEach((x) => x.toggleClass("is-active", x === item));
      this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
      this.plugin.actions.reveal(view, th);
    });
  }

  onResize() {
    this.fitArea();
  }

  /** Zone de saisie ouverte dans le panneau, s'il y en a une. */
  private composerArea(): HTMLTextAreaElement | null {
    return this.kept?.composer.querySelector<HTMLTextAreaElement>("textarea.ma-textarea") ?? null;
  }

  /** Ajuste la hauteur de la zone de saisie à son texte et à la hauteur visible du panneau. */
  private fitArea(area = this.composerArea()) {
    if (area) fitComposer(area, this.visible().height);
  }

  private fullReset() {
    this.kept = null;
    this.closeSuggest();
    this.contentEl.empty();
    this.popKeys();
  }

  /** Ferme la liste de suggestions du compositeur qui disparaît (sa minuterie de recherche comprise). */
  private closeSuggest() {
    const s = this.suggest;
    this.suggest = null;
    s?.close();
  }

  private clearFocusTimer() {
    if (this.focusTimer === null) return;
    this.contentEl.win.clearTimeout(this.focusTimer);
    this.focusTimer = null;
  }
}

/** Élément de fil gardé d'un rendu à l'autre, avec le compositeur qu'il porte et la saisie à laquelle il répond. */
interface Kept {
  item: HTMLElement;
  composer: HTMLElement;
  editing: ComposeRequest;
  path: string;
  categories: string;
}

/** Le fil contient-il toujours l'entrée où se place le compositeur ? */
function hostsComposer(th: Thread, req: ComposeRequest): boolean {
  if (req.mode === "edit" && req.id.includes(".")) return th.replies.some((r) => r.id === req.id);
  return th.id === req.id;
}
