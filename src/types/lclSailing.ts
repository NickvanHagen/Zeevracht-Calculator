export const lclSailingFields = ['vesselVoyage', 'etd', 'eta', 'cargoCutoff', 'documentCutoff', 'transitDays', 'routing'] as const;

export type LclSailing = Record<(typeof lclSailingFields)[number], string>;

export type LclSailingOption = LclSailing & { id: string; included: boolean };

export const emptyLclSailing: LclSailing = {
  vesselVoyage: '',
  etd: '',
  eta: '',
  cargoCutoff: '',
  documentCutoff: '',
  transitDays: '',
  routing: '',
};

export function isLclSailing(value: unknown): value is LclSailing {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return lclSailingFields.every(field => typeof row[field] === 'string');
}

export function restoreLclSailingOptions(value: unknown): LclSailingOption[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is LclSailingOption =>
    isLclSailing(row) && 'id' in row && typeof row.id === 'string' &&
    'included' in row && typeof row.included === 'boolean');
}

export function selectedLclSailings(rows: LclSailingOption[]): LclSailing[] {
  return rows.filter(row => row.included).map(row =>
    Object.fromEntries(lclSailingFields.map(field => [field, row[field].trim()])) as LclSailing);
}
