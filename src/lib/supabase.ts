import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()
export const isTurnstileConfigured = Boolean(turnstileSiteKey)
export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('Supabase no está configurado todavía.')
  }
  return supabase
}

export async function ensureAnonymousUser(displayName?: string, captchaToken?: string): Promise<User> {
  const client = requireSupabase()
  const { data: sessionData } = await client.auth.getSession()
  if (sessionData.session?.user) return sessionData.session.user

  const options: { data?: { display_name: string }; captchaToken?: string } = {}
  if (displayName) options.data = { display_name: displayName }
  if (captchaToken) options.captchaToken = captchaToken

  const { data, error } = await client.auth.signInAnonymously({
    options: Object.keys(options).length > 0 ? options : undefined,
  })
  if (error || !data.user) throw error ?? new Error('No se pudo crear la sesión de invitado.')
  return data.user
}
