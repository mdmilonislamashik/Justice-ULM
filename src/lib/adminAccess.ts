import type { SupabaseClient } from '@supabase/supabase-js'

type CachedAdminStatus = { expiresAt: number; value: Promise<boolean> }
const adminStatusCache = new Map<string, CachedAdminStatus>()

// This cache only controls UI visibility. Privileged Edge Functions and SQL
// routines must continue to enforce administrator authorization independently.
export function getCachedAdminStatus(client: SupabaseClient, userId: string, ttlMs = 30_000): Promise<boolean> {
  if (!userId) return Promise.resolve(false)
  const cached = adminStatusCache.get(userId)
  if (cached && cached.expiresAt > Date.now()) return cached.value

  const value = Promise.resolve(client.rpc('is_ad_center_admin'))
    .then(({ data, error }) => !error && data === true)
    .catch(() => false)

  adminStatusCache.set(userId, { expiresAt: Date.now() + ttlMs, value })
  return value
}
