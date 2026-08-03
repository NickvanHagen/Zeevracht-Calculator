export type ParsedNvoValidity = {
  endDate: string;
  startDate: string;
};

const toIsoDate = (day: string, month: string, year: string) => `${year}-${month}-${day}`;

export function parseNvoValidity(validity: string | undefined): ParsedNvoValidity | undefined {
  if (!validity) {
    return undefined;
  }

  const compactMatch = validity.match(/(\d{2})(\d{2})(\d{4})\s*-\s*(\d{2})(\d{2})(\d{4})/);
  if (compactMatch) {
    return {
      startDate: toIsoDate(compactMatch[1], compactMatch[2], compactMatch[3]),
      endDate: toIsoDate(compactMatch[4], compactMatch[5], compactMatch[6]),
    };
  }

  const slashMatch = validity.match(/(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/);
  if (slashMatch) {
    return {
      startDate: toIsoDate(slashMatch[1], slashMatch[2], slashMatch[3]),
      endDate: toIsoDate(slashMatch[4], slashMatch[5], slashMatch[6]),
    };
  }

  return undefined;
}

export function isNvoValidityExpired(validity: string | undefined, today = new Date()) {
  const parsedValidity = parseNvoValidity(validity);

  if (!parsedValidity) {
    return false;
  }

  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate(),
  ).padStart(2, '0')}`;

  return parsedValidity.endDate < todayKey;
}
