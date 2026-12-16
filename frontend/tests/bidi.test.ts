import { describe, expect, it } from 'vitest';
import { inspectText, sample } from '@/features/tools/bidi';

describe('mixed-direction text inspector', () => {
  it('leaves ordinary Arabic and code untouched', () => {
    const text = 'مفتاح <bdi>v1.5</bdi> 🔧';
    expect(inspectText(text)).toEqual({ matches: [], visible: text });
  });
  it('distinguishes intentional isolates from hidden spacing', () => {
    const { matches, visible } = inspectText(sample);
    expect(matches.map((m) => m.name)).toEqual(['LRI', 'PDI', 'ZWSP']);
    expect(visible).toContain('arab\\u200Bdev');
    expect(visible).toContain('\\u2066v1.5\\u2069');
  });
  it('counts Unicode code points, keeping UTF-16 selection offsets', () => {
    const input = 'س\r\n🔧\u200f👩\u200d💻';
    const { matches, visible } = inspectText(input);
    expect(matches).toEqual([
      { name: 'RLM', hex: '200F', line: 2, column: 2, offset: 5 },
      { name: 'ZWJ', hex: '200D', line: 2, column: 4, offset: 8 },
    ]);
    expect(visible).toBe('س\r\n🔧\\u200F👩\\u200D💻');
  });
});
