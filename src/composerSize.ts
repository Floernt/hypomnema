// Hauteur de la zone de saisie du panneau — fonction pure, sans dépendance à Obsidian.

export interface ComposerSizeInput {
  /** Hauteur du texte seul, marges intérieures exclues (px). */
  content: number;
  /** Hauteur d'une ligne (px). */
  line: number;
  /** Hauteur visible du panneau (px) ; 0 ou inconnue : pas de plafond. */
  available: number;
  /** Marges intérieures et bordures verticales de la zone (px), ajoutées au résultat (box-sizing: border-box). */
  chrome?: number;
}

export const MIN_LINES = 4;
export const RESERVE_LINES = 2;
export const RESERVE_RATIO = 0.25;
export const CAP_RATIO = 0.6;
/** Hauteur de ligne prise quand la mesure est inexploitable. */
export const FALLBACK_LINE = 20;

const usable = (n: number | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/**
 * Hauteur de la zone : le contenu plus une réserve (le plus grand de deux lignes et de 25 % du contenu), au moins
 * quatre lignes, au plus 60 % de la hauteur visible. Au-delà du plafond, `capped` : la zone défile. Le plancher
 * l'emporte sur le plafond quand le panneau est trop bas pour les deux.
 */
export function composerHeight({ content, line, available, chrome }: ComposerSizeInput): { height: number; capped: boolean } {
  const l = usable(line) ? line : FALLBACK_LINE;
  const c = usable(content) ? content : 0;
  const ch = usable(chrome) ? chrome : 0;
  const floor = MIN_LINES * l + ch;
  const wanted = Math.max(c + Math.max(RESERVE_LINES * l, RESERVE_RATIO * c) + ch, floor);
  if (!usable(available)) return { height: Math.ceil(wanted), capped: false };
  const cap = Math.max(CAP_RATIO * available, floor);
  return wanted > cap ? { height: Math.ceil(cap), capped: true } : { height: Math.ceil(wanted), capped: false };
}
