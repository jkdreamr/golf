const normalize = value => value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') || '';

function edit(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}

export function search(rows, text) {
  const query = normalize(text);
  function rank([, name, place, book]) {
    if (!query) return book ? -1 : 0;
    const title = normalize(name);
    if (title === query) return -2;
    if (title.includes(query)) return -1;
    const words = (title + ' ' + normalize(place)).split(' ');
    let total = 0;
    for (const term of query.split(' ')) {
      const limit = term.length < 4 ? 0 : term.length < 7 ? 1 : 2;
      const distance = Math.min(...words.map(word => word.startsWith(term) ? 0 : edit(term, word)));
      if (distance > limit) return Infinity;
      total += distance;
    }
    return total;
  }
  return rows.map(row => [rank(row), row]).filter(([score]) => Number.isFinite(score))
    .sort(([a, left], [b, right]) => a - b || left[1].localeCompare(right[1])).map(([, row]) => row);
}
