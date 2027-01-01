import { describe, expect, it } from "vitest";
import { num, parseFlag, parseNumber, parsePercent, quote, signed } from "../../src/virtualdj/script.js";

describe("script", () => {
  it("quotes text, and refuses what VDJscript cannot hold", () => {
    expect(quote("C:\\Müller\\Don't Stop & Go.mp3")).toBe('"C:\\Müller\\Don\'t Stop & Go.mp3"');
    expect(quote('12" mix')).toBe("'12\" mix'");
    for (const bad of [`12" don't`, "a`b", "a\nb"]) expect(() => quote(bad)).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
  });

  it("writes numbers without exponents and with a sign for relative moves", () => {
    expect([num(1e-7), num(33.333333), signed(4), signed(-4)]).toEqual(["0", "33.3333", "+4", "-4"]);
  });

  it("reads the forms VirtualDJ may answer with", () => {
    expect(["true", "on", "yes", "1", "false", "off", "0", ""].map(parseFlag)).toEqual([true, true, true, true, false, false, false, false]);
    expect(["128.50", "128,5 BPM", "-2", "+3", "", "n/a"].map(parseNumber)).toEqual([128.5, 128.5, -2, 3, undefined, undefined]);
    expect(["75%", "0.75", "1", "0", "1%", "1.03", "103", ""].map(parsePercent)).toEqual([75, 75, 100, 0, 1, 103, 103, undefined]);
  });
});
