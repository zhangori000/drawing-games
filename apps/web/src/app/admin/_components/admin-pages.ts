/** The developer pages that share a key, in the order the link row shows them. */
export const ADMIN_PAGES = [
  { id: 'community', href: '/admin/community', label: 'Reported packs' },
  { id: 'ideas', href: '/admin/ideas', label: 'Ideas' },
  { id: 'load', href: '/admin/load', label: 'Server load' },
] as const

export type AdminPage = (typeof ADMIN_PAGES)[number]['id']
