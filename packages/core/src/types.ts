// Domain types shared by every surface. Personal fields (head, phone, tole,
// token codes) live only in FamilyDetails and TokenView; public and authority
// outputs have their own types in privacy.ts and never include them.

export type Role =
  | "volunteer"
  | "ward_officer"
  | "palika_officer"
  | "palika_admin"
  | "partner_coordinator"
  | "authority_viewer"
  | "system";

export interface Actor {
  userId: string;
  displayName: string;
  role: Role;
  orgId: string | null;
  deviceId: string;
}

export type ItemId = "food" | "tarp" | "hygiene";
export type ItemCounts = Record<ItemId, number>;

export type HouseDamage = "none" | "damaged" | "destroyed";

export interface Members {
  women: number;
  childrenUnder5: number;
  elderly: number;
  disabled: number;
}

export interface NeedFlags {
  displaced: boolean;
  foodLost: boolean;
  pregnant: boolean;
  womenHeaded: boolean;
}

export interface FamilyDetails {
  head: string;
  phone: string | null;
  ward: number;
  tole: string;
  size: number;
  members: Members;
  house: HouseDamage;
  flags: NeedFlags;
  // The family agreed to share these details with the palika for relief.
  consent?: boolean;
}

export type RemovalCategory = "moved_away" | "not_affected" | "duplicate_entry" | "other";

export type FamilyStatus = "nothing" | "token" | "received" | "removed";
