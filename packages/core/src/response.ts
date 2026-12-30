// A response is the palika's record that relief has started for a disaster,
// and on whose word: a BIPAD incident, a DHM bulletin or the local disaster
// management committee's decision. Junkiri records that decision; it never
// makes it.

export type Hazard = "flood" | "landslide" | "fire" | "other";
export const HAZARDS: readonly Hazard[] = ["flood", "landslide", "fire", "other"];

export type SourceKind = "bipad" | "dhm" | "committee" | "other";
export const SOURCE_KINDS: readonly SourceKind[] = ["bipad", "committee", "dhm", "other"];

// BIPAD hazard ids, from bipadportal.gov.np/api/v1/hazard/ (read 30 Dec 2026).
export const BIPAD_HAZARD: Record<Hazard, number | null> = { flood: 11, landslide: 17, fire: 10, other: null };

// Official counts copied from BIPAD's loss record when the incident was linked.
// Counts only: BIPAD's loss record holds no names.
export interface BipadLoss {
  deaths: number;
  missing: number;
  injured: number;
  familiesAffected: number;
  familiesEvacuated: number;
  familiesRelocated: number;
  housesDestroyed: number;
  housesDamaged: number;
}

export interface BipadIncident {
  id: number;
  title: string;
  titleNe: string;
  incidentOn: string; // ISO date and time, as BIPAD gives it
  loss: BipadLoss | null;
  fetchedAt: string; // when Junkiri copied it
}

export interface ResponseSource {
  kind: SourceKind;
  // A bulletin or decision number and date, e.g. "Decision 4, 2083-08-28".
  reference: string;
  bipad: BipadIncident | null;
}

export interface ResponseDetails {
  hazard: Hazard;
  startedOn: string; // YYYY-MM-DD
  wards: number[]; // affected wards, ascending
  source: ResponseSource;
}

// The record's page on BIPAD's open API (no login needed).
export const bipadIncidentUrl = (id: number) => `https://bipadportal.gov.np/api/v1/incident/${id}/?expand=loss`;
