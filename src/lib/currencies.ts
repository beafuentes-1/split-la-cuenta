export type CurrencyOption = {
  code: string
  symbol: string
  nameEs: string
  nameEn: string
  region: string
}

export const CURRENCIES: readonly CurrencyOption[] = [
  { code: 'USD', symbol: '$', nameEs: 'Dólar (SV / PA / EE. UU.)', nameEn: 'US Dollar (SV / PA / US)', region: 'SV' },
  { code: 'GTQ', symbol: 'Q', nameEs: 'Quetzal (Guatemala)', nameEn: 'Guatemalan Quetzal', region: 'GT' },
  { code: 'CRC', symbol: '₡', nameEs: 'Colón (Costa Rica)', nameEn: 'Costa Rican Colón', region: 'CR' },
  { code: 'HNL', symbol: 'L', nameEs: 'Lempira (Honduras)', nameEn: 'Honduran Lempira', region: 'HN' },
  { code: 'NIO', symbol: 'C$', nameEs: 'Córdoba (Nicaragua)', nameEn: 'Nicaraguan Córdoba', region: 'NI' },
  { code: 'COP', symbol: '$', nameEs: 'Peso colombiano', nameEn: 'Colombian Peso', region: 'CO' },
  { code: 'MXN', symbol: '$', nameEs: 'Peso mexicano', nameEn: 'Mexican Peso', region: 'MX' },
  { code: 'DOP', symbol: 'RD$', nameEs: 'Peso dominicano', nameEn: 'Dominican Peso', region: 'DO' },
  { code: 'PEN', symbol: 'S/', nameEs: 'Sol (Perú)', nameEn: 'Peruvian Sol', region: 'PE' },
  { code: 'CLP', symbol: '$', nameEs: 'Peso chileno', nameEn: 'Chilean Peso', region: 'CL' },
  { code: 'ARS', symbol: '$', nameEs: 'Peso argentino', nameEn: 'Argentine Peso', region: 'AR' },
  { code: 'EUR', symbol: '€', nameEs: 'Euro', nameEn: 'Euro', region: 'EU' },
] as const

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code)
