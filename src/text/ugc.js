import { normalizeComparableText } from './normalization.js';

const UGC_CODE_PATTERN = /^[A-Z]{2}[CZ]\d{3}(?:>\d{3})?$/;
const UGC_RANGE_PATTERN = /^([A-Z]{2}[CZ])?(\d{3})(?:>(\d{3}))?$/;

export function extractLeadingUgcLines(lines) {
  const ugcLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      break;
    }

    if (looksLikeUgcLine(trimmed, ugcLines.length > 0)) {
      ugcLines.push(trimmed);
      if (/\d{6}-$/.test(trimmed)) {
        break;
      }
      continue;
    }

    break;
  }

  return ugcLines;
}

export function expandUgcCodes(ugcLines) {
  const compact = ugcLines.join('');
  const tokens = compact.split('-').map((token) => token.trim()).filter(Boolean);
  const codes = [];
  let currentPrefix;

  for (const token of tokens) {
    if (/^\d{6}$/.test(token)) {
      continue;
    }

    const match = token.match(UGC_RANGE_PATTERN);
    if (!match) {
      continue;
    }

    const [, explicitPrefix, startValue, endValue] = match;
    if (explicitPrefix) {
      currentPrefix = explicitPrefix;
    }

    if (!currentPrefix) {
      continue;
    }

    const start = Number(startValue);
    const end = Number(endValue ?? startValue);
    const min = Math.min(start, end);
    const max = Math.max(start, end);

    for (let value = min; value <= max; value += 1) {
      codes.push(`${currentPrefix}${String(value).padStart(3, '0')}`);
    }
  }

  return codes;
}

export function segmentMatchesArea(segment, area) {
  const wantedCodes = new Set((area.ugcCodes ?? []).map((code) => code.trim().toUpperCase()));
  for (const code of segment.ugcCodes) {
    if (wantedCodes.has(code)) {
      return true;
    }
  }

  const wantedNames = [area.name, ...(area.names ?? [])]
    .filter(Boolean)
    .map(normalizeComparableText)
    .filter(Boolean);

  if (wantedNames.length === 0) {
    return false;
  }

  const comparableSegment = normalizeComparableText(segment.lines.join('\n'));
  return wantedNames.some((name) => comparableSegment.includes(name));
}

export function looksLikeUgcStart(line) {
  return extractUgcCodesFromLine(line).some((code) => UGC_CODE_PATTERN.test(code));
}

function looksLikeUgcLine(line, isContinuation) {
  if (looksLikeUgcStart(line)) {
    return true;
  }

  if (!isContinuation) {
    return false;
  }

  return /^[A-Z0-9>, -]+-$/.test(line);
}

function extractUgcCodesFromLine(line) {
  return line
    .trim()
    .split('-')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => /^[A-Z]{2}[CZ]\d{3}/.test(part));
}
