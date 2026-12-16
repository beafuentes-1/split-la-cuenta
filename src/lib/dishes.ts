import type { Locale } from './types'

export const EPS = 1e-6

export type DishCategory =
  | 'pupusa'
  | 'platter'
  | 'tamal'
  | 'seafood'
  | 'soup'
  | 'salad'
  | 'grill'
  | 'fresco'
  | 'coffee'
  | 'wine'
  | 'beer'
  | 'dessert'
  | 'default'

export function getDishCategory(name: string): DishCategory {
  const n = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
  if (/(pupusa|revuelta|loroco|frijol con queso|queso con loroco|ayote|chicharron con queso|jalapeno con queso|baleada|arepa|gordita)/.test(n)) {
    return 'pupusa'
  }
  if (/(yuca|chicharron|pepesca|pescadita|merienda|casamiento|tipico|desayuno|entrada|guacamole|nachos|totopos|papas|fries|patatas|bravas|platano|platanos|patacones|tostones|casado|vigoron|bandeja paisa|mofongo|causa|croquetas|pastel de choclo|hummus|bruschetta)/.test(n)) {
    return 'platter'
  }
  if (/(tamal|tamales|nacatamal|chuchito|rigua|pastelito|empanada|nuegado|elote loco|taco|burrito|enchilada|flauta)/.test(n)) {
    return 'tamal'
  }
  if (/(coctel de concha|conchas|curiles|ceviche|camaron|shrimp|mariscada|marisco|pulpo|pescado|corvina|salmon|sushi|roll|sashimi|nigiri|maki)/.test(n)) {
    return 'seafood'
  }
  if (/(sopa|ramen|pho|caldo|consome|crema|gallina india|pata|pepian|jocon|kakik)/.test(n)) {
    return 'soup'
  }
  if (/(ensalada|salad|caesar|cesar|poke|bowl)/.test(n)) {
    return 'salad'
  }
  if (/(vino|wine|malbec|cabernet|merlot|prosecco|champagne|sangria|tinto|rosado|margarita|mojito|spritz|negroni|coctel|cocktail|gin|ron|martini|pina colada)/.test(n)) {
    return 'wine'
  }
  if (/(cerveza|beer|pilsener|suprema|golden|cadejo|gallo|imperial|club colombia|aguila|cristal|quilmes|ipa|lager|michelada|stout|pinta)/.test(n)) {
    return 'beer'
  }
  if (/(cafe|coffee|espresso|latte|cappuccino|capuchino|americano|cortado|atol|shuco|cacao|chocolate caliente|matcha|te\b|tea\b)/.test(n)) {
    return 'coffee'
  }
  if (/(horchata|morro|cebada|tamarindo|jamaica|chan|cas\b|chicha|chicheme|morir sonando|mote con huesillo|kolashanpan|kola shanpan|fresco|limonada|jugo|juice|refresco|soda|agua|coca|cola|licuado|minuta)/.test(n)) {
    return 'fresco'
  }
  if (/(quesadilla|semita|postre|flan|pastel|cake|helado|ice cream|churro|tiramisu|brownie|cheesecake|tres leches|gelato|poleada|budin|torreja|arroz en leche|alfajor)/.test(n)) {
    return 'dessert'
  }
  if (/(carne|steak|ribeye|churrasco|asada|asado|provoleta|filete|pollo|chicken|costilla|pizza|flatbread|pasta|spaghetti|burger|hamburguesa|pan con pollo|panes con pollo)/.test(n)) {
    return 'grill'
  }
  return 'default'
}

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message ?? '')
  }
  return ''
}

export async function resolveFunctionError(error: unknown): Promise<unknown> {
  if (typeof error === 'object' && error !== null && 'context' in error) {
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      try {
        const body = (await context.clone().json()) as { error?: unknown; message?: unknown }
        const detail = typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : ''
        if (detail) return new Error(`${detail} (HTTP ${context.status})`)
        return new Error(`HTTP ${context.status}`)
      } catch {
        return new Error(`HTTP ${context.status}`)
      }
    }
  }
  return error
}

export function readableError(error: unknown, locale: Locale): string {
  const message = extractErrorMessage(error)
  if (/captcha|turnstile/i.test(message)) {
    return locale === 'es'
      ? 'No se pudo verificar la protección antibots. Inténtalo de nuevo.'
      : 'Could not verify bot protection. Please try again.'
  }
  if (/row-level security|permission denied|not allowed/i.test(message)) {
    return locale === 'es'
      ? 'No tienes permiso para realizar esta acción.'
      : 'You do not have permission to do that.'
  }
  if (/429|rate limit/i.test(message)) {
    return locale === 'es'
      ? 'Alcanzaste el límite temporal de consultas AI. Inténtalo más tarde.'
      : 'AI rate limit reached for now. Please try again later.'
  }
  if (/ai receipt service is not configured|dining assistant is not configured|503/i.test(message)) {
    return locale === 'es'
      ? 'El servicio AI aún no está configurado en Supabase (falta OPENAI_API_KEY en Edge Functions → Secrets).'
      : 'AI service is not configured in Supabase yet (missing OPENAI_API_KEY in Edge Functions → Secrets).'
  }
  if (/receipt ai could not read|502/i.test(message)) {
    return locale === 'es'
      ? 'La AI no pudo leer esta foto del recibo. Intenta con una foto más nítida y bien iluminada.'
      : 'AI could not read this receipt photo. Try a clearer, well-lit photo.'
  }
  if (/not configured|no está configurado/i.test(message)) {
    return locale === 'es'
      ? 'Primero configura Supabase en .env.local.'
      : 'Configure Supabase in .env.local first.'
  }
  return locale === 'es'
    ? 'No se pudo completar la acción. Inténtalo de nuevo.'
    : 'We could not complete that action. Please try again.'
}

export function relativeTime(date: string, locale: Locale): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000))
  if (minutes < 1) return locale === 'es' ? 'ahora' : 'now'
  if (minutes < 60) return locale === 'es' ? `hace ${minutes} min` : `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return locale === 'es' ? `hace ${hours} h` : `${hours}h ago`
  const days = Math.round(hours / 24)
  return locale === 'es' ? `hace ${days} d` : `${days}d ago`
}
