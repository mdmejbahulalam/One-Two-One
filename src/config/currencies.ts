/** Currencies offered in workspace settings (ISO 4217). */
export const CURRENCIES = [
  { code: 'USD', label: 'US dollar (USD)' },
  { code: 'EUR', label: 'Euro (EUR)' },
  { code: 'GBP', label: 'British pound (GBP)' },
  { code: 'CAD', label: 'Canadian dollar (CAD)' },
  { code: 'AUD', label: 'Australian dollar (AUD)' },
  { code: 'NZD', label: 'New Zealand dollar (NZD)' },
  { code: 'INR', label: 'Indian rupee (INR)' },
  { code: 'BDT', label: 'Bangladeshi taka (BDT)' },
  { code: 'SGD', label: 'Singapore dollar (SGD)' },
  { code: 'AED', label: 'UAE dirham (AED)' },
  { code: 'ZAR', label: 'South African rand (ZAR)' },
  { code: 'JPY', label: 'Japanese yen (JPY)' },
  { code: 'CHF', label: 'Swiss franc (CHF)' },
  { code: 'SEK', label: 'Swedish krona (SEK)' },
  { code: 'BRL', label: 'Brazilian real (BRL)' },
  { code: 'MXN', label: 'Mexican peso (MXN)' },
] as const;

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as unknown as readonly [
  string,
  ...string[],
];
