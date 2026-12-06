import { describe, expect, it } from "vitest";
import { composerHeight } from "../src/composerSize";

const line = 20;

describe("composerHeight", () => {
  it("garde quatre lignes au minimum pour un texte court", () => {
    expect(composerHeight({ content: line, line, available: 1000 })).toEqual({ height: 80, capped: false });
    expect(composerHeight({ content: 0, line, available: 1000 })).toEqual({ height: 80, capped: false });
  });

  it("ajoute deux lignes de réserve tant que le quart du contenu est plus petit", () => {
    // 5 lignes = 100 px ; 25 % = 25 px < 40 px
    expect(composerHeight({ content: 100, line, available: 1000 })).toEqual({ height: 140, capped: false });
  });

  it("passe à une réserve de 25 % quand le contenu grandit", () => {
    // 20 lignes = 400 px ; 25 % = 100 px > 40 px
    expect(composerHeight({ content: 400, line, available: 1000 })).toEqual({ height: 500, capped: false });
  });

  it("laisse toujours un espace vide sous la dernière ligne", () => {
    for (let n = 1; n <= 30; n++) {
      const { height, capped } = composerHeight({ content: n * line, line, available: 10000 });
      expect(capped).toBe(false);
      expect(height).toBeGreaterThanOrEqual(n * line + 2 * line);
    }
  });

  it("plafonne à 60 % de la hauteur visible, au-delà la zone défile", () => {
    expect(composerHeight({ content: 800, line, available: 1000 })).toEqual({ height: 600, capped: true });
  });

  it("n'est pas plafonnée tant que contenu et réserve tiennent sous le plafond", () => {
    // 480 + 120 = 600 = plafond exact
    expect(composerHeight({ content: 480, line, available: 1000 })).toEqual({ height: 600, capped: false });
  });

  it("ajoute marges intérieures et bordures, plafond compris", () => {
    expect(composerHeight({ content: 100, line, available: 1000, chrome: 10 })).toEqual({ height: 150, capped: false });
    expect(composerHeight({ content: 800, line, available: 1000, chrome: 10 })).toEqual({ height: 600, capped: true });
  });

  it("garde le plancher de quatre lignes même si le panneau est minuscule", () => {
    expect(composerHeight({ content: 400, line, available: 50 })).toEqual({ height: 80, capped: true });
    expect(composerHeight({ content: 20, line, available: 50 })).toEqual({ height: 80, capped: false });
  });

  it("arrondit au pixel supérieur", () => {
    expect(composerHeight({ content: 101, line: 19.5, available: 1000 }).height).toBe(140);
  });

  it("ne plafonne pas si la hauteur visible est inconnue ou nulle", () => {
    for (const available of [0, -10, NaN, Infinity]) {
      expect(composerHeight({ content: 800, line, available })).toEqual({ height: 1000, capped: false });
    }
  });

  it("prend une hauteur de ligne de repli si la mesure est inexploitable", () => {
    for (const bad of [0, -5, NaN, Infinity]) {
      const r = composerHeight({ content: 0, line: bad, available: 1000 });
      expect(Number.isFinite(r.height)).toBe(true);
      expect(r.height).toBeGreaterThan(0);
      expect(r.height).toBeLessThan(200);
    }
  });

  it("traite un contenu inexploitable comme vide", () => {
    for (const bad of [-100, NaN, Infinity]) {
      expect(composerHeight({ content: bad, line, available: 1000 })).toEqual({ height: 80, capped: false });
    }
    expect(composerHeight({ content: 100, line, available: 1000, chrome: NaN })).toEqual({ height: 140, capped: false });
  });
});
