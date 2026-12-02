import { emptyLclSailing, type LclSailing } from '../types/lclSailing.js';

type TextBox = { text: string; bbox: { x0: number; x1: number; y0: number; y1: number } };
type Word = TextBox & { symbols?: TextBox[]; columnX?: number };
type TextLine = { y: number; text: string };
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const middleY = (word: Word) => (word.bbox.y0 + word.bbox.y1) / 2;

function splitJoinedDates(word: Word): Word[] {
  const dates = word.text.match(/\d{2}[/.-]\d{2}[/.-]20\d{2}/g);
  const symbols = word.symbols;
  if (!dates || dates.length < 2 || dates.join('') !== word.text ||
      symbols?.map(symbol => symbol.text).join('') !== word.text) return [word];

  // Use the recognised character positions to put each date back in its own column.
  let start = 0;
  return dates.map(text => {
    const x0 = symbols[start].bbox.x0;
    start += text.length;
    const x1 = symbols[start - 1].bbox.x1;
    return { text, bbox: { ...word.bbox, x0, x1 }, columnX: (x0 + x1) / 2 };
  });
}

function dateFromText(text: string): string {
  const numeric = /\b(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(20\d{2})\b/.exec(text);
  const named = /\b(\d{1,2})\s*([a-z]{3})\s*(20\d{2})\b/i.exec(text);
  const match = numeric ?? named;
  if (!match) return '';
  const year = Number(match[3]);
  const day = Number(match[1]);
  const month = numeric ? Number(match[2]) : months.indexOf(match[2].toLowerCase()) + 1;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return date.toISOString().slice(0, 10);
}

function cutoffFromText(text: string) {
  const date = dateFromText(text);
  const time = /\b([01]\d|2[0-3]):([0-5]\d)\b/.exec(text);
  return date && time ? `${date} ${time[0]}` : date;
}

function toLines(words: Word[], tolerance: number): TextLine[] {
  const groups: { y: number; words: Word[] }[] = [];
  for (const word of [...words].sort((a, b) => middleY(a) - middleY(b))) {
    const y = middleY(word);
    const group = groups.at(-1);
    if (group && y - group.y <= tolerance) group.words.push(word);
    else groups.push({ y, words: [word] });
  }
  return groups.map(({ y, words }) => ({
    y,
    text: words.sort((a, b) => a.bbox.x0 - b.bbox.x0).map(word => word.text).join(' '),
  }));
}

const headings: Record<keyof LclSailing, RegExp> = {
  vesselVoyage: /^vessel$/i,
  cargoCutoff: /^cfs$/i,
  documentCutoff: /^docs?$/i,
  etd: /^(etd|ed)$/i,
  eta: /^eta$/i,
  transitDays: /^transit$/i,
  routing: /^routing$/i,
};

export function parseLclSailings(words: Word[]): LclSailing[] {
  const arrivalHeader = words.find(word => headings.eta.test(word.text));
  if (!arrivalHeader) return [];
  const height = arrivalHeader.bbox.y1 - arrivalHeader.bbox.y0;
  const header = words.filter(word => Math.abs(middleY(word) - middleY(arrivalHeader)) <= height * 1.4);
  const columns = (Object.keys(headings) as (keyof LclSailing)[])
    .flatMap(field => {
      const label = header.find(word => headings[field].test(word.text));
      return label ? [{ field, left: label.bbox.x0 - height * 0.65 }] : [];
    })
    .sort((a, b) => a.left - b.left);
  if (!columns.some(column => column.field === 'etd') || !columns.some(column => column.field === 'vesselVoyage')) return [];

  const bodyWords = words.filter(word => middleY(word) > middleY(arrivalHeader) + height).flatMap(splitJoinedDates);
  const columnLines = new Map(columns.map(({ field, left }, index) => {
    const right = columns[index + 1]?.left ?? Infinity;
    const inColumn = bodyWords.filter(word => {
      const x = word.columnX ?? word.bbox.x0;
      return x >= left && x < right;
    });
    return [field, toLines(inColumn, height * 0.65)] as const;
  }));
  const anchors = [...(columnLines.get('eta') ?? []), ...(columnLines.get('etd') ?? [])]
    .filter(line => dateFromText(line.text))
    .sort((a, b) => a.y - b.y)
    .reduce<number[]>((rows, line) => {
      if (line.y - (rows.at(-1) ?? -Infinity) > height) rows.push(line.y);
      return rows;
    }, []);

  return anchors.map((anchor, index) => {
    // The two cut-off columns often use a second line for the time.
    const previous = anchors[index - 1];
    const next = anchors[index + 1];
    const top = previous === undefined ? anchor - height * 2 : (previous + anchor) / 2;
    const bottom = next === undefined ? anchor + height * 2 : (anchor + next) / 2;
    const cell = (field: keyof LclSailing) => (columnLines.get(field) ?? [])
      .filter(line => line.y >= top && line.y < bottom)
      .map(line => line.text).join(' ').trim();
    return {
      ...emptyLclSailing,
      vesselVoyage: cell('vesselVoyage'),
      routing: cell('routing'),
      cargoCutoff: cutoffFromText(cell('cargoCutoff')),
      documentCutoff: cutoffFromText(cell('documentCutoff')),
      etd: dateFromText(cell('etd')),
      eta: dateFromText(cell('eta')),
      transitDays: /^\d{1,3}\b/.exec(cell('transitDays'))?.[0] ?? '',
    };
  });
}
