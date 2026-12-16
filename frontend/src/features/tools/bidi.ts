// Directional controls plus common invisible spacing and joining characters.
// Preserve joiners, even between emoji. This is an inspector, not a normalizer.
const marks = new Map<number, string>([
  [0x061c, 'ALM'],
  [0x200e, 'LRM'],
  [0x200f, 'RLM'],
  [0x202a, 'LRE'],
  [0x202b, 'RLE'],
  [0x202c, 'PDF'],
  [0x202d, 'LRO'],
  [0x202e, 'RLO'],
  [0x2066, 'LRI'],
  [0x2067, 'RLI'],
  [0x2068, 'FSI'],
  [0x2069, 'PDI'],
  [0x200b, 'ZWSP'],
  [0x200c, 'ZWNJ'],
  [0x200d, 'ZWJ'],
  [0x2060, 'WJ'],
  [0xfeff, 'BOM'],
]);

export const sample = 'const title = "نسخة \u2066v1.5\u2069";\nconst slug = "arab\u200bdev";';

export function inspectText(input: string) {
  const matches = [];
  let line = 1,
    column = 1,
    offset = 0;
  let visible = '';
  for (const char of input) {
    const point = char.codePointAt(0)!;
    const name = marks.get(point);
    if (name) {
      const hex = point.toString(16).toUpperCase().padStart(4, '0');
      matches.push({ name, hex, line, column, offset });
      visible += '\\u' + hex;
    } else {
      visible += char;
    }
    if (char === '\n' || (char === '\r' && input[offset + 1] !== '\n')) {
      line++;
      column = 1;
    } else {
      column++;
    }
    // Selection ranges count UTF-16 units. Reader-facing columns count code points.
    offset += char.length;
  }
  return { matches, visible };
}
