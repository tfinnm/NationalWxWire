import { normalizeNewlines } from './normalization.js';
import { looksLikeUgcStart } from './ugc.js';

const DEFAULT_SOURCE_LINE_WIDTH = 69;

export function unwrapNwsLineWrappedText(productText, { sourceLineWidth = DEFAULT_SOURCE_LINE_WIDTH } = {}) {
  const lines = normalizeNewlines(productText).split('\n');
  const output = [];
  let pendingLine = null;
  let pendingSourceLine = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = trimRight(lines[index]);
    const nextLine = index + 1 < lines.length ? trimRight(lines[index + 1]) : null;

    if (line.trim() === '') {
      flushPending(output, pendingLine);
      pendingLine = null;
      pendingSourceLine = null;
      output.push('');
      continue;
    }

    if (pendingLine === null) {
      pendingLine = line;
      pendingSourceLine = line;
      continue;
    }

    if (shouldJoinLines(pendingLine, pendingSourceLine, line, nextLine, { sourceLineWidth })) {
      pendingLine = joinWrappedLines(pendingLine, line);
      pendingSourceLine = line;
    } else {
      output.push(pendingLine);
      pendingLine = line;
      pendingSourceLine = line;
    }
  }

  flushPending(output, pendingLine);
  return output.join('\n');
}

function shouldJoinLines(currentLine, currentSourceLine, nextLine, followingLine, { sourceLineWidth }) {
  if (currentSourceLine.length > sourceLineWidth || nextLine.length > sourceLineWidth) {
    return false;
  }

  if (shouldKeepLineBreakAfter(currentLine, { followingLine: nextLine })) {
    return false;
  }

  if (shouldKeepLineBreakBefore(nextLine, { followingLine })) {
    return false;
  }

  if (nextLine.trimStart().startsWith('*') || nextLine.trimStart().startsWith('...')) {
    return false;
  }

  if (isAreaNameListLine(currentLine) || isAreaNameListLine(nextLine)) {
    return isAreaNameListLine(currentLine) && isAreaNameListLine(nextLine);
  }

  return true;
}

function shouldKeepLineBreakBefore(line, { followingLine } = {}) {
  const trimmed = line.trim();

  if (!trimmed) {
    return true;
  }

  return (
    isDelimiter(trimmed) ||
    isProductHeaderLine(trimmed) ||
    isUgcLine(trimmed) ||
    isVtecLine(trimmed) ||
    isCodedLine(trimmed) ||
    isHeadlineLine(trimmed) ||
    isDotLineStart(trimmed) ||
    isAllCapsStandaloneLine(trimmed) ||
    isTabularLine(line)
  );
}

function shouldKeepLineBreakAfter(line, { followingLine } = {}) {
  const trimmed = line.trim();

  if (!trimmed) {
    return true;
  }

  return (
    isDelimiter(trimmed) ||
    isProductHeaderLine(trimmed) ||
    isUgcLine(trimmed) ||
    isVtecLine(trimmed) ||
    isCodedLine(trimmed) ||
    isHeadlineLine(trimmed) ||
    isDotSectionHeading(trimmed, followingLine) ||
    isAllCapsStandaloneLine(trimmed) ||
    isTabularLine(line)
  );
}

function joinWrappedLines(currentLine, nextLine) {
  const left = trimRight(currentLine);
  const right = nextLine.trimStart();

  if (!left) {
    return right;
  }

  if (!right) {
    return left;
  }

  if (isAreaNameListLine(left) && isAreaNameListLine(right)) {
    return `${left}${right}`;
  }

  return `${left} ${right}`;
}

function flushPending(output, pendingLine) {
  if (pendingLine !== null) {
    output.push(pendingLine);
  }
}

function trimRight(value) {
  return String(value ?? '').replace(/\s+$/g, '');
}

function isDelimiter(trimmed) {
  return trimmed === '$$' || trimmed === '&&' || trimmed === '=';
}

function isProductHeaderLine(trimmed) {
  return (
    /^\d{3}$/.test(trimmed) ||
    /^[A-Z]{4}\d{2}\s+[A-Z]{4}\s+\d{6}(?:\s+[A-Z]{3})?$/.test(trimmed) ||
    /^[A-Z]{3}[A-Z0-9]{3}$/.test(trimmed) ||
    /^National Weather Service\b/i.test(trimmed) ||
    /^\d{1,4}\s+[AP]M\s+[A-Z]{2,4}\s+\w{3}\s+\w{3}\s+\d{1,2}\s+\d{4}$/i.test(trimmed)
  );
}

function isUgcLine(trimmed) {
  return looksLikeUgcStart(trimmed) || /^[A-Z0-9>, -]+-\d{6}-$/.test(trimmed);
}

function isVtecLine(trimmed) {
  return /^\/[A-Z]\.[A-Z]{3}\.[A-Z0-9]{4}\.[A-Z]{2}\.[A-Z]\./.test(trimmed);
}

function isCodedLine(trimmed) {
  return (
    /^(LAT|LON|TIME|MOT|LOC)\.\.\./.test(trimmed) ||
    /^(TORNADO|HAIL THREAT|WIND THREAT|MAX HAIL SIZE|MAX WIND GUST|FLASH FLOOD DAMAGE THREAT)\.\.\./.test(trimmed)
  );
}

function isHeadlineLine(trimmed) {
  return /^\.\.\..+\.\.\.$/.test(trimmed);
}

function isDotLineStart(trimmed) {
  return /^\.[A-Z0-9][A-Z0-9 .'/()-]*\.\.\./.test(trimmed);
}

function isDotSectionHeading(trimmed, followingLine) {
  if (!/^\.[A-Z0-9][A-Z0-9 .'/()-]*\.\.\./.test(trimmed)) {
    return false;
  }

  if (/^\.(DAY ONE|DAYS TWO THROUGH SEVEN|SPOTTER INFORMATION STATEMENT|DISCUSSION|AVIATION|MARINE|FIRE WEATHER|HYDROLOGY)\b/.test(trimmed)) {
    return true;
  }

  const afterEllipsis = trimmed.replace(/^\.[^.]+\.{3}/, '').trim();
  return !afterEllipsis || afterEllipsis === afterEllipsis.toUpperCase() || !followingLine || followingLine.trim() === '';
}

function isAllCapsStandaloneLine(trimmed) {
  if (trimmed.length > 45 || /[a-z]/.test(trimmed) || /[.!?,:;]$/.test(trimmed)) {
    return false;
  }

  return /^[A-Z0-9][A-Z0-9 /&'().*-]*$/.test(trimmed) && /[A-Z]{3}/.test(trimmed);
}

function isTabularLine(line) {
  const trimmed = line.trim();

  if (/^(CITY|STATION\/POSITION)\s{2,}/.test(trimmed)) {
    return true;
  }

  if (/^(TMP|TEMP|AIR|DEWPT|RH|WIND|PRES|REMARKS)\b/.test(trimmed)) {
    return true;
  }

  return trimmed.split(/\s{2,}/).length >= 3;
}

function isAreaNameListLine(line) {
  const trimmed = line.trim();

  return (
    trimmed.endsWith('-') &&
    !isUgcLine(trimmed) &&
    /^[A-Z][A-Za-z .'\/()-]+-$/.test(trimmed)
  );
}
