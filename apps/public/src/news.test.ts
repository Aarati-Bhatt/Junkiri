import { describe, expect, it } from "vitest";
import { reliefNews, type Snapshot } from "./news";

const snap = (...wards: [ward: number, received: number, families: number][]): Snapshot => ({
  received: wards.reduce((s, [, r]) => s + r, 0),
  wards: wards.map(([ward, received, families]) => ({ ward, received, families })),
});

describe("reliefNews", () => {
  it("says one more family, in the ward where the hand-over happened", () => {
    expect(reliefNews(snap([3, 2, 8], [4, 0, 9]), snap([3, 2, 8], [4, 1, 9]))).toEqual({ by: 1, wards: [4] });
  });

  it("adds up hand-overs in several wards", () => {
    expect(reliefNews(snap([3, 2, 8], [4, 0, 9]), snap([3, 3, 8], [4, 2, 9]))).toEqual({ by: 3, wards: [3, 4] });
  });

  it("is quiet when a removed family that had relief is restored", () => {
    expect(reliefNews(snap([2, 4, 8]), snap([2, 5, 9]))).toBeNull();
  });

  it("is quiet when a duplicate is reopened, even beside a real hand-over elsewhere", () => {
    const r = reliefNews(snap([1, 5, 7], [2, 4, 8]), snap([1, 6, 8], [2, 5, 8]));
    expect(r).toEqual({ by: 1, wards: [2] });
  });

  it("never says more than the palika's own rise, when another ward fell", () => {
    // Ward 1 merged two families who had both received; ward 2 had a hand-over.
    expect(reliefNews(snap([1, 6, 7], [2, 4, 8]), snap([1, 5, 7], [2, 6, 8]))).toEqual({ by: 1, wards: [2] });
  });

  it("is quiet when nothing rose, or the total fell", () => {
    expect(reliefNews(snap([1, 5, 7]), snap([1, 5, 7]))).toBeNull();
    expect(reliefNews(snap([1, 5, 7]), snap([1, 4, 7]))).toBeNull();
  });

  it("ignores a ward it has not seen before", () => {
    expect(reliefNews(snap([1, 5, 7]), snap([1, 5, 7], [2, 1, 1]))).toBeNull();
  });
});
