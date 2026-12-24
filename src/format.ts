// Prices are whole cents: 4800 is $48, 4850 is $48.50.
export const money = (cents: number, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export const optionName = (options: Record<string, string>) => Object.values(options).join(', ');
