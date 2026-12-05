/**
 * Application roles (ARCHITECTURE.md §8.2). Must stay equal to the SQL `Role` lookup table (Phase 5).
 */
export const KNOWN_ROLES = ['viewer', 'editor', 'hr_admin', 'system_admin'] as const;

export type Role = (typeof KNOWN_ROLES)[number];

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  viewer: 'Viewer',
  editor: 'Editor',
  hr_admin: 'HR Admin',
  system_admin: 'System Admin',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (KNOWN_ROLES as readonly string[]).includes(value);
}
