const stopWords = new Set(
  'this that these those for the and from with are have was were into you your not على إلى التي الذي هذا هذه تلك عند لكن كما وقد بعد قبل بين من في عن حتى خلال'.split(
    ' ',
  ),
);

// Score complete sentences by the vocabulary they share with other sentences.
// Never include source code, table cells or quoted material in the author's words.
export function extractSummary(content, language) {
  const segmenter =
    typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(language, { granularity: 'sentence' }) : null;
  const sentences = new Map();
  const frequency = new Map();
  let remaining = 80000;
  for (const node of content.querySelectorAll('p, li')) {
    if (node.closest('blockquote, pre, table') || (node.matches('li') && node.querySelector('p, li'))) continue;
    const text = node.textContent.replace(/\s+/gu, ' ').trim();
    remaining -= text.length;
    if (remaining < 0) break;
    const parts = segmenter
      ? Array.from(segmenter.segment(text), (part) => part.segment)
      : text.split(/(?<=[.!؟?])\s+/u);
    for (const part of parts) {
      const sentence = part.trim();
      if (sentence.length > 380 || sentences.has(sentence)) continue;
      const words = sentence.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
      if (words.length < 4) continue;
      const terms = new Set(words.filter((word) => word.length > 2 && !stopWords.has(word)));
      if (!terms.size) continue;
      for (const term of terms) frequency.set(term, (frequency.get(term) ?? 0) + 1);
      sentences.set(sentence, terms);
    }
  }
  if (sentences.size < 2) return [];
  const ranked = Array.from(sentences, ([sentence, terms], index) => {
    let score = 0;
    for (const term of terms) score += Math.log(frequency.get(term));
    return { sentence, index, score: score / Math.sqrt(terms.size) };
  });
  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(4, Math.ceil(ranked.length / 3)))
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
}
