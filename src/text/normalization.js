export function normalizeNewlines(value) {
  return String(value ?? '').replace(/\r\r\n/g, '\n').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function normalizeComparableText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function linesToText(lines) {
  return trimTrailingBlankLines(lines).join('\n').concat('\n');
}

export function trimTrailingBlankLines(lines) {
  const copy = [...lines];
  while (copy.length > 0 && copy[copy.length - 1].trim() === '') {
    copy.pop();
  }
  return copy;
}
