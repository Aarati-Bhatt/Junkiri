import { BIPAD_HAZARD, type BipadIncident, type BipadLoss, type Hazard } from "@junkiri/core";

// Read-only look-ups on the BIPAD Portal's open API (NDRRMA). No login, no key,
// and nothing about any family is ever sent: only a district id, a hazard id or
// an incident number. Replies are narrowed to the few fields Junkiri keeps.

export const BIPAD_API = "https://bipadportal.gov.np/api/v1";
const TIMEOUT_MS = 8000;
const LIST_LIMIT = 20;

export class BipadUnavailable extends Error {}

type Fetcher = typeof fetch;

async function getJson(fetcher: Fetcher, path: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetcher(`${BIPAD_API}${path}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BipadUnavailable("BIPAD did not answer");
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new BipadUnavailable(`BIPAD answered ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new BipadUnavailable("BIPAD sent something that is not JSON");
  }
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 10_000_000) : 0);
const results = (v: unknown): unknown[] => {
  const r = obj(v)?.results;
  return Array.isArray(r) ? r : [];
};

function toLoss(v: unknown): BipadLoss | null {
  const l = obj(v);
  if (!l) return null;
  return {
    deaths: num(l.peopleDeathCount),
    missing: num(l.peopleMissingCount),
    injured: num(l.peopleInjuredCount),
    familiesAffected: num(l.familyAffectedCount),
    familiesEvacuated: num(l.familyEvacuatedCount),
    familiesRelocated: num(l.familyRelocatedCount),
    housesDestroyed: num(l.infrastructureDestroyedHouseCount),
    housesDamaged: num(l.infrastructureAffectedHouseCount),
  };
}

export function toIncident(v: unknown, fetchedAt: string): BipadIncident | null {
  const i = obj(v);
  if (!i || typeof i.id !== "number" || !Number.isInteger(i.id) || i.id < 1) return null;
  return { id: i.id, title: str(i.title), titleNe: str(i.titleNe), incidentOn: str(i.incidentOn, 40), loss: toLoss(i.loss), fetchedAt };
}

// Districts change rarely: one list per server instance is enough.
let districts: { id: number; en: string; ne: string }[] | null = null;

export async function bipadDistrictId(fetcher: Fetcher, name: string): Promise<number | null> {
  const want = name.trim().toLowerCase();
  if (!want) return null;
  if (!districts) {
    const list = results(await getJson(fetcher, "/district/?format=json&limit=100"));
    const parsed = list.flatMap((d) => {
      const o = obj(d);
      return o && typeof o.id === "number" ? [{ id: o.id, en: str(o.title_en ?? o.title).toLowerCase(), ne: str(o.title_ne) }] : [];
    });
    if (!parsed.length) throw new BipadUnavailable("BIPAD sent no districts");
    districts = parsed;
  }
  return districts.find((d) => d.en === want || d.ne === name.trim())?.id ?? null;
}

// For tests.
export const forgetBipadDistricts = () => { districts = null; };

export async function bipadIncidents(fetcher: Fetcher, districtId: number, hazard: Hazard, now: Date): Promise<BipadIncident[]> {
  const h = BIPAD_HAZARD[hazard];
  const q = `/incident/?format=json&expand=loss&ordering=-incident_on&limit=${LIST_LIMIT}&district=${districtId}${h ? `&hazard=${h}` : ""}`;
  const at = now.toISOString();
  return results(await getJson(fetcher, q)).flatMap((r) => toIncident(r, at) ?? []);
}

export async function bipadIncident(fetcher: Fetcher, id: number, now: Date): Promise<BipadIncident | null> {
  return toIncident(await getJson(fetcher, `/incident/${id}/?format=json&expand=loss`), now.toISOString());
}
