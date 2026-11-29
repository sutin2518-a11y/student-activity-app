export type SchoolInformationMenu = {
  id: string;
  competition_id: string;
  title: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export const CUSTOM_SCHOOL_INFORMATION_PREFIX = "custom:";

export function schoolInformationMenuKey(id: string): `custom:${string}` {
  return `${CUSTOM_SCHOOL_INFORMATION_PREFIX}${id}`;
}

export function schoolInformationMenuIdFromKey(key: string): string | null {
  if (!key.startsWith(CUSTOM_SCHOOL_INFORMATION_PREFIX)) return null;
  const id = key.slice(CUSTOM_SCHOOL_INFORMATION_PREFIX.length).trim();
  return id || null;
}
