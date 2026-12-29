const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…', eacute: 'é', middot: '·' };
export const decode = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);

export function toText(html = '') {
  if (/&lt;\w/.test(html)) html = decode(html); // some feeds escape their HTML
  return decode(html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|h[1-6]|ul|ol|section|tr)>|<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[\u00a0\u200b\t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/•\s*\n+/g, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Finds stated pay. Hourly pay is converted to a yearly figure, and a single figure becomes both ends of the range.
export function payOf(text) {
  text = text.replace(/(\$\s?\d{2,3}), (?=\d[05]0\b)/g, '$1,'); // "$160, 000"
  const cents = s => Math.round(s * 100) / 100, num = (s, k) => parseFloat(s.replace(/,/g, '')) * (k ? 1000 : 1);
  const yr = /(?:\$|USD\s?)\s?(\d{2,3}(?:,\d{3})+|\d{5,6}|\d{2,3}(?:\.\d)?(?=\s?k))(?:\.\d{2})?\s?(k?)\b(?:[^$\d]{0,30}?(?:-|–|—|\bto\b|\band\b)[^\d]{0,12}|\s+\$\s?)(\d{2,3}(?:,\d{3})+|\d{5,6}|\d{2,3}(?:\.\d)?(?=\s?k))(?:\.\d{2})?\s?(k?)/gi;
  for (const m of text.matchAll(yr)) {
    const max = num(m[3], m[4]), min = num(m[1], m[2] || (m[4] && num(m[1]) < 1000));
    if (min >= 20000 && max >= min && max <= 1500000) return { min: Math.round(min), max: Math.round(max) };
  }
  const ends = text.match(/minimum[^$]{0,120}\$\s?(\d{2,3},\d{3})\b[^$]{0,40}maximum[^$]{0,120}\$\s?(\d{2,3},\d{3})\b/i);
  if (ends && num(ends[2]) >= num(ends[1]) && num(ends[1]) >= 20000) return { min: num(ends[1]), max: num(ends[2]) };
  const hr = /\$\s?(\d{2,3}(?:\.\d{1,3})?)(?!,|\d|\s?k)[^$\d]{0,25}?(?:-|–|—|\bto\b|\band\b)[^\d]{0,8}(\d{2,3}(?:\.\d{1,3})?)(?!,|\d|\s?k|\s?million)/gi;
  for (const m of text.matchAll(hr)) {
    const near = text.slice(Math.max(0, m.index - 120), m.index + m[0].length + 60);
    const a = cents(m[1]), b = cents(m[2]);
    if (/hour|\/\s?hr|p\/h|pay ?(scale|range|rate)|salary range|market data/i.test(near) && a >= 10 && b >= a && b <= 300) return { min: Math.round(a * 2080), max: Math.round(b * 2080), hourly: [a, b] };
  }
  // One figure on its own counts only where the words around it say it's the pay for the job.
  for (const m of text.matchAll(/\$\s?(\d{2,3},\d{3}|\d{2,3}(?:\.\d{1,2})?)(?![\d,]|\.\d|\s?(?:k|m|b|million|billion)\b)/gi)) {
    const before = text.slice(Math.max(0, m.index - 90), m.index), next = text.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/(up to|over|least|[-–—+])\s*$|bonus|stipend|allowance|reimburs|budget|revenue/i.test(before)) continue;
    const n = num(m[1]);
    if (m[1].includes(',')) { if (/salary|base pay|compensation|pay rate/i.test(before) && n >= 20000) return { min: n, max: n }; }
    else if (n >= 10 && n <= 300 && (/^\s*(per|an|\/)\s?(hour|hr)\b/i.test(next) ? /\bpay|compensation|salary|\brate\b|wage/i : /hourly rate|market data\.\s*$/i).test(before)) return { min: Math.round(n * 2080), max: Math.round(n * 2080), hourly: [n, n] };
  }
  return null;
}

export function isoDate(v) {
  if (!v) return null;
  const d = new Date(typeof v === 'number' && v < 1e12 ? v * 1000 : v);
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
