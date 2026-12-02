export function toSurchargeInputValue(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim().replace(',', '.');
  // The settings RPC can return a trailing decimal point, which a number input cannot display.
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return undefined;
  const percentage = Number(text);
  return Number.isFinite(percentage) ? String(percentage) : undefined;
}
