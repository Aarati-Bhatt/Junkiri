import { describe, expect, it } from "vitest";
import { POINTS_TABLE, pointsFor, pointsFromTable } from "./priority";

describe("pointsFromTable", () => {
  it("adds the ticked needs from the table", () => {
    expect(pointsFromTable(POINTS_TABLE, ["displaced", "childUnder5"])).toEqual({ total: 30, counted: ["displaced", "childUnder5"] });
  });

  it("counts a house once: destroyed wins over damaged", () => {
    const r = pointsFromTable(POINTS_TABLE, ["houseDamaged", "houseDestroyed"]);
    expect(r.total).toBe(30);
    expect(r.counted).toEqual(["houseDestroyed"]);
  });

  it("is zero with nothing ticked, and ignores ticks twice over", () => {
    expect(pointsFromTable(POINTS_TABLE, []).total).toBe(0);
    expect(pointsFromTable(POINTS_TABLE, ["elderly", "elderly"]).total).toBe(10);
  });

  it("uses the palika's own table, not the default points", () => {
    const own = [{ key: "elderly" as const, points: 25 }];
    expect(pointsFromTable(own, ["elderly", "displaced"])).toEqual({ total: 25, counted: ["elderly"] });
  });

  it("agrees with pointsFor on the same family", () => {
    const fromFamily = pointsFor({
      house: "destroyed",
      flags: { displaced: true, foodLost: false, pregnant: true, womenHeaded: false },
      members: { disabled: 0, childrenUnder5: 1, elderly: 0 },
    } as Parameters<typeof pointsFor>[0]);
    expect(pointsFromTable(POINTS_TABLE, fromFamily.parts).total).toBe(fromFamily.total);
  });
});
