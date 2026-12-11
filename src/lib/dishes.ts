import type { Locale } from './types'

export const EPS = 1e-6

export function dishEmoji(name: string): string | null {
  const n = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
  if (/(pupusa|revuelta|loroco|frijol con queso|queso con loroco|ayote|chicharron con queso|jalapeno con queso)/.test(n)) return '🫓'
  if (/(yuca|chicharron|pepesca|pescadita|merienda|casamiento|tipico|desayuno)/.test(n)) return '🥘'
  if (/(tamal|tamales|rigua|pastelito|empanada de platano|empanada|nuegado|elote loco)/.test(n)) return '🫔'
  if (/(coctel de concha|conchas|curiles|ceviche|camaron|shrimp|mariscada|marisco|pulpo|pescado|salmon)/.test(n)) return '🍤'
  if (/(taco|burrito|enchilada|flauta)/.test(n)) return '🌮'
  if (/(pizza|margherita|pepperoni|focaccia)/.test(n)) return '🍕'
  if (/(burger|hamburguesa|cheeseburger|slider|pan con pollo|panes con pollo)/.test(n)) return '🍔'
  if (/(sushi|roll|sashimi|nigiri|maki|gyoza)/.test(n)) return '🍣'
  if (/(pasta|spaghetti|fettuccine|ravioli|lasagna|gnocchi|penne|carbonara)/.test(n)) return '🍝'
  if (/(ensalada|salad|caesar|cesar|poke|bowl)/.test(n)) return '🥗'
  if (/(guacamole|aguacate|avocado|nachos|totopos|entrada|hummus|bruschetta)/.test(n)) return '🥑'
  if (/(papas|fries|patatas|platano|platanos)/.test(n)) return '🍟'
  if (/(sopa|ramen|pho|caldo|consome|crema|gallina india|pata)/.test(n)) return '🍲'
  if (/(vino|wine|malbec|cabernet|merlot|prosecco|champagne|sangria|tinto|rosado)/.test(n)) return '🍷'
  if (/(cerveza|beer|pilsener|suprema|golden|cadejo|ipa|lager|michelada|stout|pinta)/.test(n)) return '🍺'
  if (/(margarita|mojito|spritz|negroni|coctel|cocktail|gin|ron|martini|pina colada)/.test(n)) return '🍹'
  if (/(cafe|coffee|espresso|latte|cappuccino|capuchino|americano|cortado|atol|shuco|chocolate caliente|matcha|te\b|tea\b)/.test(n)) return '☕'
  if (/(horchata|morro|cebada|tamarindo|chan|kolashanpan|kola shanpan|fresco|limonada|jugo|juice|refresco|soda|agua|coca|cola|licuado|minuta)/.test(n)) return '🥤'
  if (/(quesadilla|semita|postre|flan|pastel|cake|helado|ice cream|churro|tiramisu|brownie|cheesecake|tres leches|gelato|poleada|budin|torreja|arroz en leche)/.test(n)) return '🍰'
  if (/(carne|steak|ribeye|churrasco|asada|filete|pollo|chicken|costilla)/.test(n)) return '🍽️'
  return null
}

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message ?? '')
  }
  return ''
}

export function readableError(error: unknown, locale: Locale): string {
  const message = extractErrorMessage(error)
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
      ? 'El servicio AI aún no está configurado en Supabase (falta OPENAI_API_KEY).'
      : 'AI service is not configured in Supabase yet (missing OPENAI_API_KEY).'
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
