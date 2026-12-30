import type { Role } from "./types";

// Who can do what, from docs/ecosystem.md section 2. The UI uses this to hide
// actions; a real server must enforce the same table.

export type Action =
  | "register_family"
  | "update_family"
  | "answer_missed"
  | "confirm_family"
  | "resolve_duplicate"
  | "propose_removal"
  | "remove_family"
  | "restore_family"
  | "record_stock"
  | "issue_tokens"
  | "redeem_token"
  | "follow_up_conflict"
  | "set_points"
  | "enrol_devices"
  | "export_names"
  | "manage_response";

const TABLE: Record<Role, readonly Action[]> = {
  volunteer: ["register_family", "propose_removal", "redeem_token"],
  ward_officer: ["register_family", "update_family", "answer_missed", "confirm_family", "resolve_duplicate", "propose_removal", "remove_family", "restore_family", "redeem_token", "follow_up_conflict"],
  palika_officer: ["register_family", "update_family", "answer_missed", "resolve_duplicate", "propose_removal", "remove_family", "restore_family", "record_stock", "issue_tokens", "redeem_token", "follow_up_conflict", "manage_response"],
  palika_admin: ["register_family", "update_family", "answer_missed", "resolve_duplicate", "propose_removal", "remove_family", "restore_family", "record_stock", "issue_tokens", "redeem_token", "follow_up_conflict", "set_points", "enrol_devices", "export_names", "manage_response"],
  partner_coordinator: ["record_stock"],
  authority_viewer: [],
  system: [],
};

export function can(role: Role, action: Action): boolean {
  return TABLE[role].includes(action);
}
