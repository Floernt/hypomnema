import { App, Modal, setIcon } from "obsidian";
import type { Entry, Thread } from "./syntax";
import { categoryClass, Category } from "./settings";
import { t } from "./i18n";
import { renderText, type LinkContext } from "./linkRender";
import { composerHeight } from "./composerSize";

export interface ThreadHandlers {
  onReply(rootId: string): void;
  onEdit(id: string): void;
  onDelete(id: string): void;
}

/** Ce que le panneau est en train de rédiger : un nouveau commentaire, une modification ou une réponse. */
export interface ComposeRequest {
  mode: "new" | "edit" | "reply";
  id: string; // fil (new, reply) ou entrée (edit)
  /** Préremplissage d'un nouveau commentaire (geste d'annotation) : texte, catégorie, position du curseur. */
  text?: string;
  tag?: string;
  cursor?: number;
}

export interface ComposerOptions {
  request: ComposeRequest;
  categories: Category[];
  withCategory: boolean; // racines uniquement
  draft: { text: string; tag?: string; cursor?: number };
  onSave(): void;
  onCancel(): void;
  /** Ajuste la hauteur de la zone ; appelé à chaque saisie (et par `setComposerText`). */
  fit?(area: HTMLTextAreaElement): void;
  /** Attache une liste de suggestions (liens `[[`) à la zone ; ses touches passent avant celles du compositeur. */
  attachSuggest?(area: HTMLTextAreaElement): ComposerSuggest;
}

/** Liste de suggestions attachée à la zone de saisie (voir linkSuggest.ts). */
export interface ComposerSuggest {
  /** Traite une touche si la liste est ouverte ; renvoie vrai si la touche est consommée. */
  handleKey(e: KeyboardEvent): boolean;
  /** Ferme la liste et annule ce qui est différé. */
  close(): void;
}

const QUOTE_MAX = 160;

export function truncate(s: string, max = QUOTE_MAX): string {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void) {
  const b = parent.createEl("button", { cls: "ma-btn clickable-icon", attr: { "aria-label": label } });
  setIcon(b, icon);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
}

function renderEntry(parent: HTMLElement, e: Entry, isReply: boolean, h: ThreadHandlers, categories: Category[], links: LinkContext) {
  const el = parent.createDiv({ cls: isReply ? "ma-entry ma-reply" : "ma-entry" });
  const head = el.createDiv({ cls: "ma-entry-head" });
  const meta = head.createDiv({ cls: "ma-meta" });
  meta.createSpan({ cls: "ma-date", text: e.date || t("noComment") });
  if (e.tag) {
    const cat = categories.find((c) => c.tag === e.tag);
    meta.createSpan({ cls: "ma-tag", text: cat?.name || `#${e.tag}` });
  }
  const actions = head.createDiv({ cls: "ma-actions" });
  iconButton(actions, "pencil", t("edit"), () => h.onEdit(e.id));
  iconButton(actions, "trash-2", isReply ? t("deleteReply") : t("deleteThread"), () => h.onDelete(e.id));
  if (e.text) renderText(el.createDiv({ cls: "ma-text" }), e.text, links);
}

/** Zone de saisie dans le panneau : catégorie (racines), texte, Ctrl/Cmd+Entrée pour enregistrer, Échap pour annuler. */
export function renderComposer(parent: HTMLElement, o: ComposerOptions): HTMLTextAreaElement {
  const el = parent.createDiv({ cls: o.request.mode === "reply" ? "ma-composer ma-reply" : "ma-composer" });
  el.addEventListener("click", (e) => e.stopPropagation());

  if (o.withCategory) {
    const chips = el.createDiv({ cls: "ma-chips" });
    const options: { label: string; tag?: string }[] = [
      { label: t("none") },
      ...o.categories.filter((c) => c.tag).map((c) => ({ label: c.name || `#${c.tag}`, tag: c.tag })),
    ];
    if (o.draft.tag && !o.categories.some((c) => c.tag === o.draft.tag)) options.push({ label: `#${o.draft.tag}`, tag: o.draft.tag });
    for (const opt of options) {
      const chip = chips.createEl("button", { cls: "ma-chip", text: opt.label });
      const cls = categoryClass(o.categories, opt.tag);
      if (cls) chip.addClass(cls);
      chip.toggleClass("is-selected", opt.tag === o.draft.tag);
      chip.addEventListener("click", () => {
        o.draft.tag = opt.tag;
        chips.querySelectorAll(".ma-chip").forEach((c) => c.toggleClass("is-selected", c === chip));
        area.focus();
      });
    }
  }

  const area = el.createEl("textarea", {
    cls: "ma-textarea",
    attr: { placeholder: o.request.mode === "reply" ? t("placeholderReply") : t("placeholderComment"), rows: "4" },
  });
  area.value = o.draft.text;
  // Le panneau se redessine pendant la rédaction : la position du curseur est gardée avec le brouillon.
  if (o.draft.cursor !== undefined) area.setSelectionRange(o.draft.cursor, o.draft.cursor);
  const keep = () => (o.draft.cursor = area.selectionStart);
  area.addEventListener("input", () => {
    o.draft.text = area.value;
    keep();
    o.fit?.(area);
  });
  area.addEventListener("keyup", keep);
  area.addEventListener("mouseup", keep);
  // La liste s'insère juste après la zone, avant la barre Annuler/Enregistrer (créée plus bas).
  const suggest = o.attachSuggest?.(area);
  area.addEventListener("keydown", (e) => {
    // Liste ouverte : flèches, Entrée, Tab et Échap sont pour elle (Échap la ferme sans annuler le brouillon).
    if (suggest?.handleKey(e)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      o.onSave();
    } else if (e.key === "Escape") {
      e.preventDefault();
      o.onCancel();
    }
  });

  const bar = el.createDiv({ cls: "ma-composer-bar" });
  bar.createEl("button", { text: t("cancel") }).addEventListener("click", () => o.onCancel());
  bar.createEl("button", { cls: "mod-cta", text: t("save") }).addEventListener("click", () => o.onSave());
  return area;
}

/**
 * Remplace le texte de la zone par programme (autocomplétion, insertion) et place le curseur. Un événement
 * `input` est émis, comme après une frappe : le brouillon, la position du curseur et la hauteur suivent.
 */
export function setComposerText(area: HTMLTextAreaElement, value: string, cursor = value.length) {
  area.value = value;
  const at = Math.max(0, Math.min(cursor, value.length));
  area.setSelectionRange(at, at);
  area.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Ajuste la hauteur de la zone de saisie à son texte (voir `composerHeight`). La hauteur passe par la variable
 * CSS `--ma-area-h`, et la classe `is-capped` signale le plafond, où la zone défile. `available` est la hauteur
 * visible du panneau. Rien n'est fait si la zone n'est pas affichée : sa mesure serait nulle.
 */
export function fitComposer(area: HTMLTextAreaElement, available: number) {
  if (!area.isConnected || area.offsetParent === null) return;
  // Réduire la zone le temps de la mesure raccourcit le panneau, ce qui ramènerait son défilement vers le haut :
  // on note celui des ancêtres défilés, et celui de la zone elle-même, pour les rétablir.
  const scrolled: [HTMLElement, number][] = [];
  for (let p = area.parentElement; p; p = p.parentElement) if (p.scrollTop) scrolled.push([p, p.scrollTop]);
  const inner = area.scrollTop;

  area.removeClass("is-capped"); // la marge du bas propre au plafond ne doit pas entrer dans la mesure
  area.setCssProps({ "--ma-area-h": "0px" }); // à 0, scrollHeight donne le texte seul, sans le plancher de rows="4"
  const cs = area.win.getComputedStyle(area);
  const px = (v: string) => parseFloat(v) || 0;
  const padding = px(cs.paddingTop) + px(cs.paddingBottom);
  const border = px(cs.borderTopWidth) + px(cs.borderBottomWidth);
  // « normal » ne se lit pas en pixels : on prend alors 1,2 fois la taille de police, valeur usuelle des navigateurs.
  const line = parseFloat(cs.lineHeight) || px(cs.fontSize) * 1.2;
  const { height, capped } = composerHeight({ content: area.scrollHeight - padding, line, available, chrome: padding + border });

  area.setCssProps({ "--ma-area-h": `${height}px` });
  area.toggleClass("is-capped", capped);
  area.scrollTop = inner;
  for (const [p, top] of scrolled) p.scrollTop = top;
}

export interface RenderThreadOptions {
  quote?: boolean;
  categories: Category[];
  /** Rendu des liens [[…]] du texte : application, note qui contient le fil, porteur de l'aperçu. */
  links: LinkContext;
  /** Fournit le compositeur quand ce fil est en cours de rédaction. */
  composer?: (parent: HTMLElement, withCategory: boolean) => void;
  editing?: ComposeRequest | null;
}

/** Affiche un fil (commentaire + réponses), avec le compositeur à la place de l'entrée en cours d'édition. */
export function renderThread(parent: HTMLElement, th: Thread, h: ThreadHandlers, o: RenderThreadOptions) {
  if (o.quote) {
    parent.createEl("blockquote", {
      cls: "ma-quote",
      text: th.anchor ? truncate(th.quote) || t("point") : t("passageMissing"),
    });
  }
  const ed = o.editing;
  const editingRoot = ed && ((ed.mode === "new" && ed.id === th.id) || (ed.mode === "edit" && ed.id === th.id));
  if (editingRoot && o.composer) o.composer(parent, true);
  else renderEntry(parent, th.root, false, h, o.categories, o.links);

  for (const r of th.replies) {
    if (ed?.mode === "edit" && ed.id === r.id && o.composer) o.composer(parent, false);
    else renderEntry(parent, r, true, h, o.categories, o.links);
  }

  if (ed?.mode === "reply" && ed.id === th.id && o.composer) {
    o.composer(parent, false);
  } else if (!editingRoot) {
    const reply = parent.createEl("button", { cls: "ma-reply-btn", text: t("reply") });
    reply.addEventListener("click", (e) => {
      e.stopPropagation();
      h.onReply(th.id);
    });
  }
}

/** Confirmation ; par défaut, celle d'une suppression. */
export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private message: string,
    private onConfirm: () => void,
    private labels: { title?: string; button?: string; cta?: boolean } = {},
    private onDismiss: () => void = () => {},
  ) {
    super(app);
  }

  private confirmed = false;

  onOpen() {
    this.titleEl.setText(this.labels.title ?? t("confirmTitle"));
    this.contentEl.createEl("p", { text: this.message });
    const bar = this.contentEl.createDiv({ cls: "modal-button-container" });
    bar.createEl("button", { text: t("cancel") }).addEventListener("click", () => this.close());
    const cls = this.labels.cta ? "mod-cta" : "mod-warning";
    bar.createEl("button", { cls, text: this.labels.button ?? t("delete") }).addEventListener("click", () => {
      this.confirmed = true;
      this.close();
      this.onConfirm();
    });
  }

  onClose() {
    this.contentEl.empty();
    if (!this.confirmed) this.onDismiss();
  }
}
