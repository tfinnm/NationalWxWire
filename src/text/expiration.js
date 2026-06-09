import { normalizeNewlines } from './normalization.js';
import { extractLeadingUgcLines, looksLikeUgcStart } from './ugc.js';

const VTEC_TIME_RANGE_PATTERN = /\/[A-Z]\.[A-Z]{3}\.[A-Z0-9]{4}\.[A-Z]{2}\.[A-Z]\.\d{4}\.(\d{6}T\d{4}Z)-(\d{6}T\d{4}Z)\//g;

export function extractProductExpiration(productText, referenceTime = new Date()) {
  const referenceDate = parseReferenceDate(referenceTime);
  const candidates = [
    ...extractVtecExpirationDates(productText),
    ...extractUgcExpirationDates(productText, referenceDate)
  ].filter((date) => date && Number.isFinite(date.getTime()));

  if (candidates.length === 0) {
    return null;
  }

  return new Date(Math.max(...candidates.map((date) => date.getTime())));
}

export function formatExpirationDate(date) {
  return date ? date.toISOString() : null;
}

function extractVtecExpirationDates(productText) {
  const dates = [];
  for (const match of String(productText ?? '').matchAll(VTEC_TIME_RANGE_PATTERN)) {
    const date = parseVtecTimestamp(match[2]);
    if (date) {
      dates.push(date);
    }
  }
  return dates;
}

function extractUgcExpirationDates(productText, referenceDate) {
  const lines = normalizeNewlines(productText).split('\n');
  const dates = [];

  for (let index = 0; index < lines.length; index += 1) {
    if (!looksLikeUgcStart(lines[index])) {
      continue;
    }

    const ugcLines = extractLeadingUgcLines(lines.slice(index));
    const compact = ugcLines.join('');
    const match = compact.match(/(\d{6})-$/);
    if (match) {
      const date = parseUgcExpirationToken(match[1], referenceDate);
      if (date) {
        dates.push(date);
      }
    }

    index += Math.max(ugcLines.length - 1, 0);
  }

  return dates;
}

function parseReferenceDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : new Date();
}

function parseVtecTimestamp(value) {
  const match = String(value).match(/^(\d{2})(\d{2})(\d{2})T(\d{2})(\d{2})Z$/);
  if (!match || value === '000000T0000Z') {
    return null;
  }

  const [, yearValue, monthValue, dayValue, hourValue, minuteValue] = match;
  const shortYear = Number(yearValue);
  const year = shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear;
  return new Date(Date.UTC(year, Number(monthValue) - 1, Number(dayValue), Number(hourValue), Number(minuteValue)));
}

function parseUgcExpirationToken(value, referenceDate) {
  const match = String(value).match(/^(\d{2})(\d{2})(\d{2})$/);
  if (!match) {
    return null;
  }

  const [, dayValue, hourValue, minuteValue] = match;
  const day = Number(dayValue);
  const hour = Number(hourValue);
  const minute = Number(minuteValue);

  if (day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }

  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth();
  let candidate = new Date(Date.UTC(year, month, day, hour, minute));

  if (candidate.getTime() < referenceDate.getTime() - 6 * 60 * 60 * 1000) {
    candidate = new Date(Date.UTC(year, month + 1, day, hour, minute));
  }

  if (candidate.getTime() > referenceDate.getTime() + 35 * 24 * 60 * 60 * 1000) {
    candidate = new Date(Date.UTC(year, month - 1, day, hour, minute));
  }

  return candidate;
}
