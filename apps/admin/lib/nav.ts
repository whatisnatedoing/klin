import type { AdminRole } from '@klin/types';

/**
 * Who may see which area. This mirrors the role lists inside the SECURITY DEFINER functions
 * (supabase/migrations/20261223000100_admin.sql, private.admin_actor(array[...])). The database is the real gate;
 * this only decides what to show, so a role never sees a link that would answer "not authorised".
 */
export type AreaKey = 'overview' | 'reports' | 'users' | 'subscriptions' | 'waitlist' | 'content' | 'admins' | 'audit';

const EVERY_ROLE: readonly AdminRole[] = ['super_admin', 'support', 'moderator', 'content_editor', 'finance_readonly'];

export const AREA_ROLES: Record<AreaKey, readonly AdminRole[]> = {
  overview: EVERY_ROLE, // admin_overview: any admin role
  reports: ['super_admin', 'moderator', 'support'], // admin_list_reports / admin_get_report
  users: ['super_admin', 'support'], // admin_find_user, admin_set_user_disabled
  subscriptions: ['super_admin', 'support', 'finance_readonly'], // admin_list_entitlements / admin_get_entitlement
  waitlist: ['super_admin', 'support'], // admin_list_waitlist
  content: ['super_admin', 'content_editor'], // admin_list_content and the upserts
  admins: ['super_admin'], // admin_list_admins / grant / revoke
  audit: ['super_admin'], // admin_list_audit
};

/** Resolving a report and opening its media are narrower than reading it: support may read, but not decide. */
export const REPORT_WRITE_ROLES: readonly AdminRole[] = ['super_admin', 'moderator']; // admin_resolve_report
export const EVIDENCE_ROLES: readonly AdminRole[] = ['super_admin', 'moderator']; // admin_log_evidence_access

export type NavItem = { key: AreaKey; label: string; href: string };

const ITEMS: readonly NavItem[] = [
  { key: 'overview', label: 'Overview', href: '/' },
  { key: 'reports', label: 'Reports', href: '/reports' },
  { key: 'users', label: 'Users', href: '/users' },
  { key: 'subscriptions', label: 'Subscriptions', href: '/subscriptions' },
  { key: 'waitlist', label: 'Waitlist', href: '/waitlist' },
  { key: 'content', label: 'Content', href: '/content' },
  { key: 'admins', label: 'Admins', href: '/admins' },
  { key: 'audit', label: 'Audit log', href: '/audit' },
];

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === 'string' && (EVERY_ROLE as readonly string[]).includes(value);
}

export function canAccess(role: AdminRole | null | undefined, area: AreaKey): boolean {
  return !!role && AREA_ROLES[area].includes(role);
}

export function canResolveReports(role: AdminRole | null | undefined): boolean {
  return !!role && REPORT_WRITE_ROLES.includes(role);
}

export function canOpenEvidence(role: AdminRole | null | undefined): boolean {
  return !!role && EVIDENCE_ROLES.includes(role);
}

/** The links a role should see, in display order. */
export function navFor(role: AdminRole | null | undefined): NavItem[] {
  return ITEMS.filter((i) => canAccess(role, i.key));
}

export const ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: 'Super admin',
  support: 'Support',
  moderator: 'Moderator',
  content_editor: 'Content editor',
  finance_readonly: 'Finance (read-only)',
};
