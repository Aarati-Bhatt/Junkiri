// Namuna Palika, Kailali: FICTIONAL demo data. Every name, phone and place
// here is invented. Numbers match docs and the Figma prototype:
// Day 3 morning, 36 families before the live demo adds the 37th.

import { makeEvent, type EventType, type JunkiriEvent, type Payloads } from "../events";
import { seededRandom } from "../ids";
import { packageFor } from "../priority";
import { generateToken } from "../tokens";
import type { Actor, FamilyDetails, HouseDamage, ItemCounts } from "../types";

export const PALIKA_ID = "namuna";
export const PALIKA = { id: PALIKA_ID, en: "Namuna Palika, Kailali", ne: "नमुना पालिका, कैलाली", wards: 5 } as const;

const volunteer = (id: string, name: string, orgId: string): Actor => ({ userId: `u-${id}`, displayName: name, role: "volunteer", orgId, deviceId: id });

export const ACTORS = {
  sarita: volunteer("sarita", "Sarita", "namuna"),
  dipak: volunteer("dipak", "Dipak (Red Cross)", "nrcs-kailali"),
  kamala: { userId: "u-kamala", displayName: "Kamala", role: "palika_officer", orgId: "namuna", deviceId: "office" },
  gita: { userId: "u-gita", displayName: "Gita, Ward 4 secretary", role: "ward_officer", orgId: "namuna-ward-4", deviceId: "office" },
  ramesh: { userId: "u-ramesh", displayName: "Ramesh, Red Cross Kailali", role: "partner_coordinator", orgId: "nrcs-kailali", deviceId: "office" },
} satisfies Record<string, Actor>;

export const VOLUNTEER_WARDS: Record<string, number[]> = { sarita: [3, 4], dipak: [3, 4, 5] };

const wardSecretary = (ward: number): Actor => ({ userId: `u-ward-${ward}`, displayName: `Ward ${ward} secretary`, role: "ward_officer", orgId: `namuna-ward-${ward}`, deviceId: "office" });

type Need = "displaced" | "food" | "pregnant" | "women" | "child" | "elderly" | "disabled";
type Fate = "R" | "T" | "N";

interface Spec {
  key: string;
  ward: number;
  head: string;
  tole: string;
  phone: string | null;
  size: number;
  house: HouseDamage;
  needs: Need[];
  fate: Fate;
  unconfirmed?: boolean;
}

const s = (key: string, ward: number, head: string, tole: string, phone: string | null, size: number, house: HouseDamage, needs: Need[], fate: Fate, unconfirmed = false): Spec =>
  ({ key, ward, head, tole, phone, size, house, needs, fate, unconfirmed });

const SPECS: Spec[] = [
  s("w1a", 1, "Dhan Maya Chaudhary", "Pipal Tole", "90000 00101", 5, "damaged", ["child"], "R"),
  s("w1b", 1, "Ram Bahadur Saud", "Pipal Tole", null, 4, "destroyed", ["displaced"], "R"),
  s("w1c", 1, "Kalpana Rana", "Simal Tole", "90000 00103", 6, "damaged", ["women", "child"], "R"),
  s("w1d", 1, "Hari Prasad Bhatt", "Simal Tole", "90000 00104", 3, "damaged", ["elderly"], "R"),
  s("w1e", 1, "Sita Devi Joshi", "Pipal Tole", "90000 00105", 4, "destroyed", ["women"], "R"),
  s("w1f", 1, "Gopal Kathariya", "Simal Tole", null, 5, "damaged", ["elderly"], "N"),
  s("w1g", 1, "Laxmi Dagaura", "Pipal Tole", "90000 00107", 4, "damaged", ["women", "child"], "N"),

  s("w2a", 2, "Bhim Bahadur Bohara", "Bazaar Tole", "90000 00108", 5, "destroyed", ["food"], "R"),
  s("w2b", 2, "Parbati Chaudhary", "Khola Tole", "90000 00109", 4, "damaged", ["women"], "R"),
  s("w2c", 2, "Krishna Rana", "Khola Tole", null, 6, "damaged", ["child"], "R"),
  s("w2d", 2, "Nirmala Saud", "Bazaar Tole", "90000 00111", 3, "damaged", ["elderly"], "R"),
  s("w2e", 2, "Gauri Shankar Joshi", "Bazaar Tole", "90000 00112", 5, "damaged", ["food"], "T"),
  s("w2f", 2, "Kunti Devi Saud", "Khola Tole", "90000 00113", 5, "destroyed", ["displaced", "elderly", "women"], "N"),
  s("w2g", 2, "Shiva Raj Dagaura", "Bazaar Tole", null, 6, "damaged", ["food", "child"], "N"),
  s("w2h", 2, "Ganesh Kathariya", "Khola Tole", "90000 00116", 3, "damaged", [], "N", true),

  s("w3a", 3, "Mina Kumari Rana", "Nadi Tole", "90000 00117", 4, "damaged", ["women"], "R"),
  s("w3b", 3, "Tek Bahadur Ayer", "Nadi Tole", "90000 00118", 5, "destroyed", ["food"], "R"),
  s("w3c", 3, "Dhan Bahadur BK", "Nadi Tole", "90000 00119", 4, "damaged", ["child"], "T"),
  s("w3d", 3, "Bishnu Prasad Chaudhary", "Kulo Tole", "90000 00115", 6, "destroyed", ["food", "child"], "N"),
  s("w3e", 3, "Bhagirathi Ojha", "Kulo Tole", "90000 00121", 4, "destroyed", ["elderly", "disabled"], "N"),
  s("w3f", 3, "Kamal Bahadur Kunwar", "Nadi Tole", null, 5, "damaged", ["food"], "N"),
  s("w3g", 3, "Durga Devi Bhatta", "Kulo Tole", "90000 00123", 2, "damaged", ["elderly", "women"], "N"),
  // Registered again later by another volunteer: a possible duplicate of w3d.
  s("w3dup", 3, "Vishnu Pd. Chaudhari", "Kulo Tol", "90000 00115", 6, "destroyed", ["food"], "N", true),

  s("w4a", 4, "Dhauli Devi Luhar", "Ghat Tole", "90000 00124", 7, "destroyed", ["displaced", "food", "disabled", "child", "elderly"], "N"),
  s("w4b", 4, "Chandra Kala Rana", "Diyara Tole", "90000 00125", 6, "destroyed", ["displaced", "food", "child", "pregnant"], "N"),
  s("w4c", 4, "Moti Rana", "Ghat Tole", "90000 00126", 5, "damaged", ["food", "child"], "N"),
  s("w4d", 4, "Birbal Chaudhary", "Ghat Tole", null, 4, "none", ["food", "elderly"], "N"),
  s("w4e", 4, "Radhika Sarki", "Ghat Tole", "90000 00128", 7, "destroyed", ["displaced", "child"], "N"),
  s("w4f", 4, "Phul Maya Dagaura", "Diyara Tole", "90000 00129", 3, "destroyed", ["women", "elderly"], "N"),
  s("w4g", 4, "Jagat Bahadur Kami", "Diyara Tole", "90000 00130", 6, "destroyed", ["displaced", "disabled"], "N"),
  s("w4h", 4, "Santa Kumari Chaudhary", "Ghat Tole", "90000 00131", 4, "damaged", ["pregnant", "child"], "N", true),

  s("w5a", 5, "Pushpa Rawal", "Bandh Tole", "90000 00132", 4, "damaged", ["women"], "R"),
  s("w5b", 5, "Lal Bahadur Thapa", "Ban Tole", "90000 00133", 5, "destroyed", ["food"], "R"),
  s("w5c", 5, "Janaki Chaudhary", "Bandh Tole", null, 3, "damaged", ["elderly"], "R"),
  s("w5d", 5, "Prem Bahadur Air", "Ban Tole", "90000 00135", 6, "damaged", ["child"], "T"),
  s("w5e", 5, "Bhawani Joshi", "Bandh Tole", "90000 00136", 3, "damaged", ["elderly"], "N"),
  s("w5f", 5, "Ratna Kumari Bam", "Ban Tole", "90000 00137", 5, "destroyed", ["food", "women"], "N", true),
];

const REMOVED: Spec = s("w2x", 2, "Dhan Singh Bista", "Bazaar Tole", "90000 00138", 4, "damaged", [], "N");

// Registered live during the demo, offline, by two volunteers: one family.
// Phone numbers start with 900, which is never a real Nepali mobile prefix (96, 97, 98).
export const LIVE_DEMO = {
  sarita: { head: "Bishnu Kumari Chaudhary", phone: "90000 00199", ward: 4, tole: "Ghat Tole", size: 6, house: "destroyed" as HouseDamage, needs: ["child"] as Need[] },
  dipak: { head: "Bisnu K. Chaudhari", phone: "90000 00199", ward: 4, tole: "Ghat Tol", size: 6, house: "destroyed" as HouseDamage, needs: ["child"] as Need[] },
};

export function detailsFrom(x: { head: string; phone: string | null; ward: number; tole: string; size: number; house: HouseDamage; needs: readonly Need[] }): FamilyDetails {
  const has = (n: Need) => x.needs.includes(n);
  return {
    head: x.head,
    phone: x.phone,
    ward: x.ward,
    tole: x.tole,
    size: x.size,
    house: x.house,
    members: {
      women: Math.ceil(x.size / 2),
      childrenUnder5: has("child") ? 1 : 0,
      elderly: has("elderly") ? 1 : 0,
      disabled: has("disabled") ? 1 : 0,
    },
    flags: { displaced: has("displaced"), foodLost: has("food"), pregnant: has("pregnant"), womenHeaded: has("women") },
    consent: true,
  };
}

// Stock left after round 1 is short by exactly this much for the next round
// (20 families with nothing, once both duplicates are settled).
export const NEXT_ROUND_SHORTAGE: ItemCounts = { food: 2, tarp: 3, hygiene: 0 };

export function buildNamuna(): { events: JunkiriEvent[]; familyId: Record<string, string>; tokenCode: Record<string, string> } {
  const random = seededRandom(37);
  const events: JunkiriEvent[] = [];
  let seq = 0;
  let clock = Date.parse("2026-12-26T04:15:00Z"); // 26 Dec, 10:00 Nepal time
  const emit = <T extends EventType>(actor: Actor, type: T, ward: number | null, payload: Payloads[T], stepMinutes = 4) => {
    clock += stepMinutes * 60_000;
    const e = makeEvent({ palikaId: PALIKA_ID, actor, now: () => new Date(clock), random }, type, ward, payload);
    seq += 1;
    events.push({ ...e, seq, receivedAt: e.occurredAt } as JunkiriEvent);
  };

  const familyId: Record<string, string> = {};
  const tokenCode: Record<string, string> = {};
  const registrar = (sp: Spec) => (sp.key === "w3dup" ? ACTORS.dipak : sp.ward >= 3 ? ACTORS.sarita : wardSecretary(sp.ward));

  for (const sp of [...SPECS.filter((x) => x.key !== "w3dup"), REMOVED]) {
    familyId[sp.key] = `fam-${sp.key}`;
    emit(registrar(sp), "family.registered", sp.ward, { familyId: familyId[sp.key]!, details: detailsFrom(sp) });
  }

  // Stock: what round 1 used, plus what is left for the next round minus the shortage.
  const sum = (specs: { size: number }[]) => specs.reduce<ItemCounts>((acc, sp) => {
    const p = packageFor(sp);
    return { food: acc.food + p.food, tarp: acc.tarp + p.tarp, hygiene: acc.hygiene + p.hygiene };
  }, { food: 0, tarp: 0, hygiene: 0 });
  const roundOne = sum(SPECS.filter((x) => x.fate !== "N"));
  // The 19 families with nothing, plus the family registered live in the demo.
  const nextRound = sum([...SPECS.filter((x) => x.fate === "N" && x.key !== "w3dup"), { size: LIVE_DEMO.sarita.size }]);
  const total: ItemCounts = {
    food: roundOne.food + nextRound.food - NEXT_ROUND_SHORTAGE.food,
    tarp: roundOne.tarp + nextRound.tarp - NEXT_ROUND_SHORTAGE.tarp,
    hygiene: roundOne.hygiene + nextRound.hygiene - NEXT_ROUND_SHORTAGE.hygiene,
  };
  const palikaShare = { food: Math.ceil(total.food * 0.6), tarp: Math.ceil(total.tarp * 0.5), hygiene: Math.ceil(total.hygiene * 0.4) };
  emit(ACTORS.kamala, "stock.received", null, { items: palikaShare, source: "Namuna Palika" }, 120);
  emit(ACTORS.ramesh, "stock.received", null, {
    items: { food: total.food - palikaShare.food, tarp: total.tarp - palikaShare.tarp, hygiene: total.hygiene - palikaShare.hygiene },
    source: "Nepal Red Cross, Kailali",
  });

  // Day 2: round 1 tokens, then hand-overs.
  clock = Date.parse("2026-12-27T03:15:00Z");
  const taken = new Set<string>();
  for (const sp of SPECS.filter((x) => x.fate !== "N")) {
    const code = generateToken(random, taken);
    taken.add(code);
    tokenCode[sp.key] = code;
    emit(ACTORS.kamala, "token.issued", sp.ward, {
      code, familyId: familyId[sp.key]!, roundId: "round-1", items: packageFor(sp), place: `Ward ${sp.ward} office`, window: "27 Dec, 10 AM–4 PM", channel: sp.phone ? "sms" : "paper",
    }, 2);
  }
  clock = Date.parse("2026-12-27T07:00:00Z");
  for (const sp of SPECS.filter((x) => x.fate === "R")) {
    const by = sp.ward >= 3 ? (sp.ward === 5 ? ACTORS.dipak : ACTORS.sarita) : wardSecretary(sp.ward);
    emit(by, "token.redeemed", sp.ward, { code: tokenCode[sp.key]!, familyId: familyId[sp.key]! }, 7);
  }

  // A removal with a reason (it can be restored).
  emit(wardSecretary(2), "family.removed", 2, { familyId: familyId.w2x!, category: "moved_away", reason: "Moved to relatives in Dhangadhi. Confirmed by the ward secretary." }, 30);

  // The ward confirms its families after the fact; relief never waits on this.
  clock = Date.parse("2026-12-27T11:00:00Z");
  for (const sp of SPECS.filter((x) => !x.unconfirmed)) emit(wardSecretary(sp.ward), "family.confirmed", sp.ward, { familyId: familyId[sp.key]! }, 1);

  // Day 3 morning: Dipak registers a family Sarita already listed.
  clock = Date.parse("2026-12-28T02:30:00Z");
  const dup = SPECS.find((x) => x.key === "w3dup")!;
  familyId.w3dup = "fam-w3dup";
  emit(ACTORS.dipak, "family.registered", 3, { familyId: familyId.w3dup, details: detailsFrom(dup) });

  // The palika records the response and the committee decision it rests on.
  // Added last so every earlier id and token code stays the same. Fictional.
  emit(ACTORS.kamala, "response.opened", null, {
    responseId: "resp-namuna-flood",
    details: { hazard: "flood", startedOn: "2026-12-26", wards: [3, 4, 5], source: { kind: "committee", reference: "Decision 1, emergency meeting, 26 Dec 2026 (demo)", bipad: null } },
  });

  return { events, familyId, tokenCode };
}
