import { describe, expect, it } from "vitest";
import { CENTER_MARGIN, centerTop, visibleBox } from "../src/panelScroll";

describe("visibleBox", () => {
  it("rend le panneau entier sans viewport visuel", () => {
    expect(visibleBox({ top: 50, bottom: 850 }, null)).toEqual({ top: 50, height: 800 });
  });

  it("rend le panneau entier quand le viewport le contient", () => {
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: 0, height: 900 })).toEqual({ top: 50, height: 800 });
  });

  it("coupe le bas du panneau sous le clavier", () => {
    // clavier de 400 px : seuls les 500 premiers pixels de l'écran restent visibles
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: 0, height: 500 })).toEqual({ top: 50, height: 450 });
  });

  it("tient compte d'un viewport visuel décalé vers le bas", () => {
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: 200, height: 400 })).toEqual({ top: 200, height: 400 });
  });

  it("revient au panneau si l'intersection est vide ou les valeurs inexploitables", () => {
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: 900, height: 300 })).toEqual({ top: 50, height: 800 });
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: NaN, height: 300 })).toEqual({ top: 50, height: 800 });
    expect(visibleBox({ top: 50, bottom: 850 }, { offsetTop: 0, height: 0 })).toEqual({ top: 50, height: 800 });
  });

  it("ne rend jamais de hauteur négative", () => {
    expect(visibleBox({ top: 100, bottom: 40 }, null)).toEqual({ top: 100, height: 0 });
    expect(visibleBox({ top: NaN, bottom: 40 }, null)).toEqual({ top: 0, height: 0 });
  });
});

describe("centerTop", () => {
  // Zone visible de 800 px à partir de y = 0 ; le compositeur fait 200 px.
  const base = { scrollTop: 1000, boxTop: 0, boxHeight: 800, elHeight: 200, maxScroll: 5000 };

  it("ne bouge pas un élément déjà au milieu", () => {
    expect(centerTop({ ...base, elTop: 300 })).toBe(1000);
  });

  it("remonte un élément placé en bas", () => {
    expect(centerTop({ ...base, elTop: 700 })).toBe(1400);
  });

  it("descend vers un élément placé en haut", () => {
    expect(centerTop({ ...base, elTop: -500 })).toBe(200);
  });

  it("aligne le haut, avec une marge, d'un élément plus haut que la zone", () => {
    expect(centerTop({ ...base, elTop: 600, elHeight: 900 })).toBe(1000 + 600 - CENTER_MARGIN);
  });

  it("borne le résultat entre 0 et le défilement maximal", () => {
    expect(centerTop({ ...base, elTop: -2000 })).toBe(0);
    expect(centerTop({ ...base, elTop: 6000 })).toBe(5000);
  });

  it("centre dans la zone réduite par le clavier", () => {
    // panneau à y = 50, clavier : zone visible de 50 à 450 ; centre = 250 ; haut voulu = 150
    expect(centerTop({ scrollTop: 0, boxTop: 50, boxHeight: 400, elTop: 600, elHeight: 200, maxScroll: 5000 })).toBe(450);
  });

  it("garde la position actuelle si une valeur est inexploitable", () => {
    expect(centerTop({ ...base, elTop: NaN })).toBe(1000);
    expect(centerTop({ ...base, elTop: 700, boxHeight: 0 })).toBe(1000);
    expect(centerTop({ ...base, elTop: 700, elHeight: Infinity })).toBe(1000);
    expect(centerTop({ ...base, elTop: 700, maxScroll: NaN })).toBe(1000);
  });

  it("borne aussi la position conservée", () => {
    expect(centerTop({ ...base, scrollTop: 9000, elTop: NaN })).toBe(5000);
    expect(centerTop({ ...base, scrollTop: NaN, elTop: 300 })).toBe(0);
    expect(centerTop({ ...base, elTop: 700, maxScroll: -10 })).toBe(0);
  });
});
