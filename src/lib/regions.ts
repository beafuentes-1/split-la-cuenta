import type { DishCategory } from './dishes'
import type { Locale } from './types'

export type RegionCode =
  | 'SV'
  | 'GT'
  | 'CR'
  | 'HN'
  | 'NI'
  | 'PA'
  | 'CO'
  | 'MX'
  | 'DO'
  | 'PE'
  | 'CL'
  | 'AR'
  | 'EU'
  | 'US'

export type TicketSampleItem = {
  category: DishCategory
  nameEs: string
  nameEn: string
  metaEs: string
  metaEn: string
  priceCents: number
}

export type RegionProfile = {
  code: RegionCode
  labelEs: string
  labelEn: string
  currency: string
  spotLabel: string
  restaurantPlaceholderEs: string
  restaurantPlaceholderEn: string
  groupPlaceholderEs: string
  groupPlaceholderEn: string
  itemPlaceholderEs: string
  itemPlaceholderEn: string
  paymentNotePlaceholderEs: string
  paymentNotePlaceholderEn: string
  ticketItems: readonly [TicketSampleItem, TicketSampleItem, TicketSampleItem]
}

export const REGION_PROFILES: Record<RegionCode, RegionProfile> = {
  SV: {
    code: 'SV',
    labelEs: 'El Salvador',
    labelEn: 'El Salvador',
    currency: 'USD',
    spotLabel: 'LOS PLANES',
    restaurantPlaceholderEs: 'Ej. Pupusería Doña Rosa',
    restaurantPlaceholderEn: 'e.g. Pupusería Doña Rosa',
    groupPlaceholderEs: 'Ej. Salida a Los Planes',
    groupPlaceholderEn: 'e.g. Los Planes dinner crew',
    itemPlaceholderEs: 'Ej. Pupusa revuelta',
    itemPlaceholderEn: 'e.g. Pupusa revuelta',
    paymentNotePlaceholderEs: 'Ej. Transferencia BAC / Chivo / efectivo',
    paymentNotePlaceholderEn: 'e.g. BAC transfer / Chivo / cash',
    ticketItems: [
      { category: 'pupusa', nameEs: 'Pupusas revueltas ×4', nameEn: 'Pupusas revueltas ×4', metaEs: 'Bea · Carlos', metaEn: 'Bea · Carlos', priceCents: 600 },
      { category: 'platter', nameEs: 'Yuca frita con chicharrón', nameEn: 'Fried yuca & chicharrón', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 850 },
      { category: 'fresco', nameEs: 'Horchata de morro', nameEn: 'Horchata de morro', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 350 },
    ],
  },
  GT: {
    code: 'GT',
    labelEs: 'Guatemala',
    labelEn: 'Guatemala',
    currency: 'GTQ',
    spotLabel: 'LA ANTIGUA',
    restaurantPlaceholderEs: 'Ej. Comedor La Antigua',
    restaurantPlaceholderEn: 'e.g. Comedor La Antigua',
    groupPlaceholderEs: 'Ej. Almuerzo en Zona 10',
    groupPlaceholderEn: 'e.g. Zona 10 lunch crew',
    itemPlaceholderEs: 'Ej. Pepián de pollo',
    itemPlaceholderEn: 'e.g. Chicken pepián',
    paymentNotePlaceholderEs: 'Ej. Transferencia BI / Banrural / efectivo',
    paymentNotePlaceholderEn: 'e.g. BI / Banrural transfer / cash',
    ticketItems: [
      { category: 'soup', nameEs: 'Pepián de pollo ×2', nameEn: 'Chicken pepián ×2', metaEs: 'Ana · Luis', metaEn: 'Ana · Luis', priceCents: 13000 },
      { category: 'tamal', nameEs: 'Chuchitos al centro', nameEn: 'Table chuchitos', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 4500 },
      { category: 'fresco', nameEs: 'Rosa de Jamaica', nameEn: 'Hibiscus fresco', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 2000 },
    ],
  },
  CR: {
    code: 'CR',
    labelEs: 'Costa Rica',
    labelEn: 'Costa Rica',
    currency: 'CRC',
    spotLabel: 'ESCALANTE',
    restaurantPlaceholderEs: 'Ej. Soda Doña Elena',
    restaurantPlaceholderEn: 'e.g. Soda Doña Elena',
    groupPlaceholderEs: 'Ej. Cena en Escalante',
    groupPlaceholderEn: 'e.g. Barrio Escalante crew',
    itemPlaceholderEs: 'Ej. Casado típico',
    itemPlaceholderEn: 'e.g. Traditional casado',
    paymentNotePlaceholderEs: 'Ej. SINPE Móvil / efectivo',
    paymentNotePlaceholderEn: 'e.g. SINPE Móvil / cash',
    ticketItems: [
      { category: 'platter', nameEs: 'Casado típico ×2', nameEn: 'Traditional casado ×2', metaEs: 'Valeria · Diego', metaEn: 'Valeria · Diego', priceCents: 900000 },
      { category: 'platter', nameEs: 'Patacones al centro', nameEn: 'Table patacones', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 420000 },
      { category: 'fresco', nameEs: 'Fresco de cas', nameEn: 'Cas fruit fresco', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 180000 },
    ],
  },
  HN: {
    code: 'HN',
    labelEs: 'Honduras',
    labelEn: 'Honduras',
    currency: 'HNL',
    spotLabel: 'VALLE DE ÁNGELES',
    restaurantPlaceholderEs: 'Ej. Comedor El Rincón',
    restaurantPlaceholderEn: 'e.g. Comedor El Rincón',
    groupPlaceholderEs: 'Ej. Salida a Valle de Ángeles',
    groupPlaceholderEn: 'e.g. Weekend crew',
    itemPlaceholderEs: 'Ej. Baleada con todo',
    itemPlaceholderEn: 'e.g. Loaded baleada',
    paymentNotePlaceholderEs: 'Ej. Transferencia BAC / Ficohsa / efectivo',
    paymentNotePlaceholderEn: 'e.g. BAC / Ficohsa transfer / cash',
    ticketItems: [
      { category: 'pupusa', nameEs: 'Baleadas con todo ×3', nameEn: 'Loaded baleadas ×3', metaEs: 'Andrea · Mateo', metaEn: 'Andrea · Mateo', priceCents: 13500 },
      { category: 'platter', nameEs: 'Yuca con chicharrón', nameEn: 'Yuca & chicharrón', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 18000 },
      { category: 'fresco', nameEs: 'Horchata de arroz', nameEn: 'Rice horchata', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 4500 },
    ],
  },
  NI: {
    code: 'NI',
    labelEs: 'Nicaragua',
    labelEn: 'Nicaragua',
    currency: 'NIO',
    spotLabel: 'GRANADA',
    restaurantPlaceholderEs: 'Ej. Fritanga La Palma',
    restaurantPlaceholderEn: 'e.g. Fritanga La Palma',
    groupPlaceholderEs: 'Ej. Paseo a Granada',
    groupPlaceholderEn: 'e.g. Granada dinner crew',
    itemPlaceholderEs: 'Ej. Nacatamal',
    itemPlaceholderEn: 'e.g. Nacatamal',
    paymentNotePlaceholderEs: 'Ej. Transferencia Lafise / BAC / efectivo',
    paymentNotePlaceholderEn: 'e.g. Lafise / BAC transfer / cash',
    ticketItems: [
      { category: 'tamal', nameEs: 'Nacatamales ×2', nameEn: 'Nacatamales ×2', metaEs: 'Camila · José', metaEn: 'Camila · José', priceCents: 24000 },
      { category: 'platter', nameEs: 'Vigorón al centro', nameEn: 'Table vigorón', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 19000 },
      { category: 'coffee', nameEs: 'Cacao frío', nameEn: 'Iced cacao', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 8500 },
    ],
  },
  PA: {
    code: 'PA',
    labelEs: 'Panamá',
    labelEn: 'Panama',
    currency: 'USD',
    spotLabel: 'CASCO VIEJO',
    restaurantPlaceholderEs: 'Ej. Fonda Lo Que Hay',
    restaurantPlaceholderEn: 'e.g. Fonda Lo Que Hay',
    groupPlaceholderEs: 'Ej. Cena en Casco Viejo',
    groupPlaceholderEn: 'e.g. Casco Viejo crew',
    itemPlaceholderEs: 'Ej. Ceviche de corvina',
    itemPlaceholderEn: 'e.g. Corvina ceviche',
    paymentNotePlaceholderEs: 'Ej. Yappy / transferencia / efectivo',
    paymentNotePlaceholderEn: 'e.g. Yappy / transfer / cash',
    ticketItems: [
      { category: 'seafood', nameEs: 'Ceviche de corvina ×2', nameEn: 'Corvina ceviche ×2', metaEs: 'Elena · Raúl', metaEn: 'Elena · Raúl', priceCents: 1600 },
      { category: 'platter', nameEs: 'Patacones rellenos', nameEn: 'Stuffed patacones', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 1150 },
      { category: 'fresco', nameEs: 'Chicheme frío', nameEn: 'Chilled chicheme', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 400 },
    ],
  },
  CO: {
    code: 'CO',
    labelEs: 'Colombia',
    labelEn: 'Colombia',
    currency: 'COP',
    spotLabel: 'CHAPINERO',
    restaurantPlaceholderEs: 'Ej. La Fogata Paisa',
    restaurantPlaceholderEn: 'e.g. La Fogata Paisa',
    groupPlaceholderEs: 'Ej. Cena en Chapinero',
    groupPlaceholderEn: 'e.g. Chapinero dinner crew',
    itemPlaceholderEs: 'Ej. Bandeja paisa',
    itemPlaceholderEn: 'e.g. Bandeja paisa',
    paymentNotePlaceholderEs: 'Ej. Nequi / Daviplata / Bancolombia',
    paymentNotePlaceholderEn: 'e.g. Nequi / Daviplata / bank transfer',
    ticketItems: [
      { category: 'platter', nameEs: 'Bandeja paisa ×2', nameEn: 'Bandeja paisa ×2', metaEs: 'Laura · Andrés', metaEn: 'Laura · Andrés', priceCents: 7600000 },
      { category: 'platter', nameEs: 'Patacones con hogao', nameEn: 'Patacones & hogao', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 2400000 },
      { category: 'fresco', nameEs: 'Limonada de coco', nameEn: 'Coconut limeade', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 1400000 },
    ],
  },
  MX: {
    code: 'MX',
    labelEs: 'México',
    labelEn: 'Mexico',
    currency: 'MXN',
    spotLabel: 'ROMA NORTE',
    restaurantPlaceholderEs: 'Ej. Taquería El Fogón',
    restaurantPlaceholderEn: 'e.g. Taquería El Fogón',
    groupPlaceholderEs: 'Ej. Cena en la Roma',
    groupPlaceholderEn: 'e.g. Roma Norte crew',
    itemPlaceholderEs: 'Ej. Tacos al pastor',
    itemPlaceholderEn: 'e.g. Tacos al pastor',
    paymentNotePlaceholderEs: 'Ej. Transferencia SPEI / efectivo',
    paymentNotePlaceholderEn: 'e.g. SPEI transfer / cash',
    ticketItems: [
      { category: 'tamal', nameEs: 'Tacos al pastor ×4', nameEn: 'Tacos al pastor ×4', metaEs: 'Fer · Diego', metaEn: 'Fer · Diego', priceCents: 14000 },
      { category: 'platter', nameEs: 'Guacamole al centro', nameEn: 'Table guacamole', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 11500 },
      { category: 'fresco', nameEs: 'Agua de horchata', nameEn: 'Horchata', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 4800 },
    ],
  },
  DO: {
    code: 'DO',
    labelEs: 'Rep. Dominicana',
    labelEn: 'Dominican Rep.',
    currency: 'DOP',
    spotLabel: 'ZONA COLONIAL',
    restaurantPlaceholderEs: 'Ej. Comedor El Malecón',
    restaurantPlaceholderEn: 'e.g. Comedor El Malecón',
    groupPlaceholderEs: 'Ej. Cena en Zona Colonial',
    groupPlaceholderEn: 'e.g. Zona Colonial crew',
    itemPlaceholderEs: 'Ej. Mofongo con chicharrón',
    itemPlaceholderEn: 'e.g. Mofongo',
    paymentNotePlaceholderEs: 'Ej. Transferencia Popular / BHD / efectivo',
    paymentNotePlaceholderEn: 'e.g. Popular / BHD transfer / cash',
    ticketItems: [
      { category: 'platter', nameEs: 'Mofongo con chicharrón', nameEn: 'Mofongo & chicharrón', metaEs: 'Carla · Miguel', metaEn: 'Carla · Miguel', priceCents: 78000 },
      { category: 'platter', nameEs: 'Tostones al centro', nameEn: 'Table tostones', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 32000 },
      { category: 'fresco', nameEs: 'Morir soñando', nameEn: 'Morir soñando', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 19000 },
    ],
  },
  PE: {
    code: 'PE',
    labelEs: 'Perú',
    labelEn: 'Peru',
    currency: 'PEN',
    spotLabel: 'MIRAFLORES',
    restaurantPlaceholderEs: 'Ej. Cevichería La Mar',
    restaurantPlaceholderEn: 'e.g. Cevichería La Mar',
    groupPlaceholderEs: 'Ej. Almuerzo en Miraflores',
    groupPlaceholderEn: 'e.g. Miraflores lunch crew',
    itemPlaceholderEs: 'Ej. Ceviche clásico',
    itemPlaceholderEn: 'e.g. Classic ceviche',
    paymentNotePlaceholderEs: 'Ej. Yape / Plin / transferencia',
    paymentNotePlaceholderEn: 'e.g. Yape / Plin / transfer',
    ticketItems: [
      { category: 'seafood', nameEs: 'Ceviche clásico ×2', nameEn: 'Classic ceviche ×2', metaEs: 'Lucía · Renzo', metaEn: 'Lucía · Renzo', priceCents: 8800 },
      { category: 'platter', nameEs: 'Causa limeña al centro', nameEn: 'Table causa limeña', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 3600 },
      { category: 'fresco', nameEs: 'Chicha morada', nameEn: 'Chicha morada', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 1800 },
    ],
  },
  CL: {
    code: 'CL',
    labelEs: 'Chile',
    labelEn: 'Chile',
    currency: 'CLP',
    spotLabel: 'PROVIDENCIA',
    restaurantPlaceholderEs: 'Ej. La Picada del Sur',
    restaurantPlaceholderEn: 'e.g. La Picada del Sur',
    groupPlaceholderEs: 'Ej. Cena en Providencia',
    groupPlaceholderEn: 'e.g. Providencia crew',
    itemPlaceholderEs: 'Ej. Pastel de choclo',
    itemPlaceholderEn: 'e.g. Pastel de choclo',
    paymentNotePlaceholderEs: 'Ej. Transferencia / Mach / efectivo',
    paymentNotePlaceholderEn: 'e.g. Bank transfer / Mach / cash',
    ticketItems: [
      { category: 'platter', nameEs: 'Pastel de choclo ×2', nameEn: 'Pastel de choclo ×2', metaEs: 'Paula · Tomás', metaEn: 'Paula · Tomás', priceCents: 2200000 },
      { category: 'tamal', nameEs: 'Empanadas de pino ×3', nameEn: 'Pino empanadas ×3', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 960000 },
      { category: 'fresco', nameEs: 'Mote con huesillo', nameEn: 'Mote con huesillo', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 380000 },
    ],
  },
  AR: {
    code: 'AR',
    labelEs: 'Argentina',
    labelEn: 'Argentina',
    currency: 'ARS',
    spotLabel: 'PALERMO',
    restaurantPlaceholderEs: 'Ej. Parrilla Don Mateo',
    restaurantPlaceholderEn: 'e.g. Parrilla Don Mateo',
    groupPlaceholderEs: 'Ej. Asado en Palermo',
    groupPlaceholderEn: 'e.g. Palermo dinner crew',
    itemPlaceholderEs: 'Ej. Empanadas criollas',
    itemPlaceholderEn: 'e.g. Empanadas criollas',
    paymentNotePlaceholderEs: 'Ej. Mercado Pago / Alias CBU / efectivo',
    paymentNotePlaceholderEn: 'e.g. Mercado Pago / CBU alias / cash',
    ticketItems: [
      { category: 'tamal', nameEs: 'Empanadas criollas ×6', nameEn: 'Empanadas criollas ×6', metaEs: 'Juli · Nico', metaEn: 'Juli · Nico', priceCents: 1500000 },
      { category: 'grill', nameEs: 'Provoleta al centro', nameEn: 'Table provoleta', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 1250000 },
      { category: 'wine', nameEs: 'Copa de Malbec', nameEn: 'Glass of Malbec', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 850000 },
    ],
  },
  EU: {
    code: 'EU',
    labelEs: 'España / Europa',
    labelEn: 'Spain / Europe',
    currency: 'EUR',
    spotLabel: 'MALASAÑA',
    restaurantPlaceholderEs: 'Ej. Taberna La Carmela',
    restaurantPlaceholderEn: 'e.g. Taberna La Carmela',
    groupPlaceholderEs: 'Ej. Tapas en Malasaña',
    groupPlaceholderEn: 'e.g. Tapas crew',
    itemPlaceholderEs: 'Ej. Croquetas de jamón',
    itemPlaceholderEn: 'e.g. Ham croquettes',
    paymentNotePlaceholderEs: 'Ej. Bizum / transferencia / efectivo',
    paymentNotePlaceholderEn: 'e.g. Bizum / SEPA transfer / cash',
    ticketItems: [
      { category: 'platter', nameEs: 'Croquetas de jamón ×6', nameEn: 'Ham croquettes ×6', metaEs: 'Marta · Hugo', metaEn: 'Marta · Hugo', priceCents: 1200 },
      { category: 'platter', nameEs: 'Patatas bravas al centro', nameEn: 'Table patatas bravas', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 850 },
      { category: 'wine', nameEs: 'Tinto de verano', nameEn: 'Tinto de verano', metaEs: 'Sofía', metaEn: 'Sofía', priceCents: 450 },
    ],
  },
  US: {
    code: 'US',
    labelEs: 'Estados Unidos',
    labelEn: 'United States',
    currency: 'USD',
    spotLabel: 'TABLE 04',
    restaurantPlaceholderEs: 'Ej. Bistro Verde',
    restaurantPlaceholderEn: 'e.g. Bistro Verde',
    groupPlaceholderEs: 'Ej. Cena del viernes',
    groupPlaceholderEn: 'e.g. Friday dinner crew',
    itemPlaceholderEs: 'Ej. Flatbread artesanal',
    itemPlaceholderEn: 'e.g. Wood-fired flatbread',
    paymentNotePlaceholderEs: 'Ej. Venmo / Zelle / efectivo',
    paymentNotePlaceholderEn: 'e.g. Venmo / Zelle / cash',
    ticketItems: [
      { category: 'grill', nameEs: 'Flatbread artesanal ×2', nameEn: 'Wood-fired flatbread ×2', metaEs: 'Maya · Sam', metaEn: 'Maya · Sam', priceCents: 2400 },
      { category: 'platter', nameEs: 'Papas con trufa al centro', nameEn: 'Truffle fries to share', metaEs: 'Compartido · ½ + ½', metaEn: 'Shared · ½ + ½', priceCents: 1200 },
      { category: 'coffee', nameEs: 'Matcha latte frío', nameEn: 'Iced matcha latte', metaEs: 'Chloe', metaEn: 'Chloe', priceCents: 650 },
    ],
  },
}

const TIMEZONE_TO_REGION: Record<string, RegionCode> = {
  'America/El_Salvador': 'SV',
  'America/Guatemala': 'GT',
  'America/Costa_Rica': 'CR',
  'America/Tegucigalpa': 'HN',
  'America/Managua': 'NI',
  'America/Panama': 'PA',
  'America/Bogota': 'CO',
  'America/Mexico_City': 'MX',
  'America/Monterrey': 'MX',
  'America/Cancun': 'MX',
  'America/Tijuana': 'MX',
  'America/Merida': 'MX',
  'America/Chihuahua': 'MX',
  'America/Mazatlan': 'MX',
  'America/Hermosillo': 'MX',
  'America/Bahia_Banderas': 'MX',
  'America/Ciudad_Juarez': 'MX',
  'America/Santo_Domingo': 'DO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'America/Punta_Arenas': 'CL',
  'America/Buenos_Aires': 'AR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
}

const LOCALE_REGION_MAP: Record<string, RegionCode> = {
  SV: 'SV',
  GT: 'GT',
  CR: 'CR',
  HN: 'HN',
  NI: 'NI',
  PA: 'PA',
  CO: 'CO',
  MX: 'MX',
  DO: 'DO',
  PE: 'PE',
  CL: 'CL',
  AR: 'AR',
  ES: 'EU',
  FR: 'EU',
  DE: 'EU',
  IT: 'EU',
  PT: 'EU',
  NL: 'EU',
  US: 'US',
}

const CURRENCY_TO_DEFAULT_REGION: Record<string, RegionCode> = {
  USD: 'SV',
  GTQ: 'GT',
  CRC: 'CR',
  HNL: 'HN',
  NIO: 'NI',
  COP: 'CO',
  MXN: 'MX',
  DOP: 'DO',
  PEN: 'PE',
  CLP: 'CL',
  ARS: 'AR',
  EUR: 'EU',
}

export function detectRegion(timeZone?: string, languages?: readonly string[]): RegionCode {
  const tz =
    timeZone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '')

  if (tz) {
    if (TIMEZONE_TO_REGION[tz]) return TIMEZONE_TO_REGION[tz]
    if (tz.startsWith('America/Argentina/')) return 'AR'
    if (tz.startsWith('Europe/')) return 'EU'
  }

  const langs =
    languages ??
    (typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : [])

  for (const tag of langs) {
    if (!tag) continue
    const parts = tag.replace('_', '-').split('-')
    const subtag = parts[1]?.toUpperCase()
    if (subtag && LOCALE_REGION_MAP[subtag]) {
      return LOCALE_REGION_MAP[subtag]
    }
  }

  return 'SV'
}

export function regionForCurrency(currency: string, fallback: RegionCode = 'SV'): RegionCode {
  if (currency === 'USD' && (fallback === 'SV' || fallback === 'PA' || fallback === 'US')) {
    return fallback
  }
  return CURRENCY_TO_DEFAULT_REGION[currency] ?? fallback
}

export function getRegionProfile(code: RegionCode): RegionProfile {
  return REGION_PROFILES[code] ?? REGION_PROFILES.SV
}

export function defaultLocaleForRegion(code: RegionCode): Locale {
  return code === 'US' ? 'en' : 'es'
}
