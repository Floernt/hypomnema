// Défilement du panneau pour centrer la zone de saisie — fonctions pures, sans dépendance à Obsidian.

export interface Span {
  top: number;
  height: number;
}

/** Marge laissée au-dessus d'un élément plus haut que la zone visible (px). */
export const CENTER_MARGIN = 12;

const finite = (n: number) => Number.isFinite(n);

/**
 * Partie visible du panneau : son rectangle (coordonnées client), coupé par le viewport visuel quand il en
 * existe un (sur mobile, la partie de l'écran au-dessus du clavier). Si l'intersection est vide ou inexploitable,
 * le panneau entier.
 */
export function visibleBox(container: { top: number; bottom: number }, viewport: { offsetTop: number; height: number } | null): Span {
  if (!finite(container.top) || !finite(container.bottom)) return { top: 0, height: 0 };
  const whole = { top: container.top, height: Math.max(0, container.bottom - container.top) };
  if (!viewport || !finite(viewport.offsetTop) || !finite(viewport.height) || viewport.height <= 0) return whole;
  const top = Math.max(container.top, viewport.offsetTop);
  const bottom = Math.min(container.bottom, viewport.offsetTop + viewport.height);
  return bottom > top ? { top, height: bottom - top } : whole;
}

export interface CenterInput {
  /** Défilement actuel du panneau. */
  scrollTop: number;
  /** Partie visible (coordonnées client), voir `visibleBox`. */
  boxTop: number;
  boxHeight: number;
  /** Élément à centrer (coordonnées client). */
  elTop: number;
  elHeight: number;
  /** Défilement maximal : scrollHeight - clientHeight. */
  maxScroll: number;
}

/**
 * Défilement qui place l'élément au milieu de la partie visible ; s'il est plus haut qu'elle, son haut est
 * aligné sur celui de la zone, avec une petite marge. Borné à [0, maxScroll]. Valeur inexploitable : la position
 * actuelle, bornée.
 */
export function centerTop({ scrollTop, boxTop, boxHeight, elTop, elHeight, maxScroll }: CenterInput): number {
  const max = finite(maxScroll) ? Math.max(0, maxScroll) : Infinity;
  const clamp = (n: number) => Math.min(max, Math.max(0, n));
  const current = clamp(finite(scrollTop) ? scrollTop : 0);
  if (![boxTop, boxHeight, elTop, elHeight].every(finite) || boxHeight <= 0 || elHeight < 0 || !finite(maxScroll)) return current;
  const wanted = elHeight + 2 * CENTER_MARGIN > boxHeight ? CENTER_MARGIN : (boxHeight - elHeight) / 2;
  return clamp(current + (elTop - boxTop) - wanted);
}
