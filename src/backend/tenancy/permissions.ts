import "server-only";

/**
 * The whole permission matrix (backend plan 3.6). Roles are fixed and reviewed in code rather than
 * stored in tables, so nothing can grant itself a permission at run time.
 */
import type { Role } from "@/backend/db/schema";

const ALL = ["owner", "admin", "editor", "auditor", "viewer"] as const;
/** Run audits and runs, review findings, act on alerts, create comparisons and reports, export. */
const RUNNERS = ["owner", "admin", "editor", "auditor"] as const;
/** Edit prompts, website details, brand, competitors, products, fix tasks, schedules, notifications. */
const EDITORS = ["owner", "admin", "editor"] as const;
const ADMINS = ["owner", "admin"] as const;
const OWNER = ["owner"] as const;

export const PERMISSIONS = {
  "organization.read": ALL,
  "organization.update": ADMINS,
  "organization.delete": OWNER,

  "member.read": ALL,
  "member.manage": ADMINS,

  /** The organization-wide activity log. A website's own history only needs website.read. */
  "activity.read": EDITORS,
  "security_log.read": ADMINS,

  "website.read": ALL,
  "website.create": ADMINS,
  "website.update": EDITORS,
  /** Activate, pause, resume, archive, restore. */
  "website.lifecycle": ADMINS,
  "website.remove": OWNER,
  "website.domain.manage": ADMINS,
  "website.verify": ADMINS,
  /** Which AI channels are tracked. They drive cost. */
  "website.channels.manage": ADMINS,

  /** Marking a brand fact verified on the owner's own word, without a linked source. */
  "brand.confirm": ADMINS,

  "prompt.read": ALL,
  "prompt.write": EDITORS,

  "audit.read": ALL,
  "audit.run": RUNNERS,
  "finding.review": RUNNERS,

  "fix.read": ALL,
  "fix.edit": EDITORS,
  "fix.approve": ADMINS,

  "monitoring.read": ALL,
  "monitoring.configure": EDITORS,
  "alert.act": RUNNERS,

  "comparison.read": ALL,
  "comparison.create": RUNNERS,

  "report.read": ALL,
  "report.export": RUNNERS,

  "notification.configure": EDITORS,
  "integration.read": ADMINS,
  "integration.manage": ADMINS,

  "usage.read": EDITORS,
  "billing.read": ADMINS,
  /** Ask for a plan change. */
  "billing.manage": OWNER,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function permissionsFor(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((permission) => can(role, permission));
}

/** Read permissions keep working while an organization is suspended; everything else stops. */
export function isReadPermission(permission: Permission): boolean {
  return permission.endsWith(".read");
}

/** Only an owner may create, change, remove or invite an owner. */
export function canManageRole(actor: Role, target: Role): boolean {
  return can(actor, "member.manage") && (actor === "owner" || target !== "owner");
}
