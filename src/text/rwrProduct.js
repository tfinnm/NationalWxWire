import { linesToText, normalizeComparableText, normalizeNewlines, trimTrailingBlankLines } from './normalization.js';
import { extractLeadingUgcLines, looksLikeUgcStart } from './ugc.js';

const SECTION_HEADING_PATTERN = /^\s*\.{3,}\s*([A-Z0-9][A-Z0-9 /&'().-]*?)\s*\.{3,}\s*$/;

export function trimRwrProduct(productText, { primarySections = [], alwaysIncludeSections = [] } = {}) {
  const parsed = parseRwrProduct(productText);
  const wantedHeadings = new Set([...primarySections, ...alwaysIncludeSections].map(normalizeSectionName));
  const selectedSections = parsed.sections.filter((section) => wantedHeadings.has(normalizeSectionName(section.heading)));

  if (selectedSections.length === 0) {
    return null;
  }

  const output = [...trimTrailingBlankLines(parsed.headerLines), ''];
  for (const section of selectedSections) {
    output.push(...trimTrailingBlankLines(section.lines));
    output.push('');
  }

  const footer = trimTrailingBlankLines(parsed.footerLines);
  if (footer.length > 0) {
    output.push(...footer);
  }

  return linesToText(output);
}

export function parseRwrProduct(productText) {
  const lines = normalizeNewlines(productText).split('\n');
  const ugcParsed = parseUgcDelimitedRwrProduct(lines);
  if (ugcParsed.sections.length > 0) {
    return ugcParsed;
  }

  const firstHeadingIndex = lines.findIndex(isSectionHeading);

  if (firstHeadingIndex === -1) {
    return {
      headerLines: trimTrailingBlankLines(lines),
      sections: [],
      footerLines: []
    };
  }

  const footerIndex = lines.findIndex((line, index) => index > firstHeadingIndex && line.trim() === '$$');
  const bodyEnd = footerIndex === -1 ? lines.length : footerIndex;
  const sections = [];
  let cursor = firstHeadingIndex;

  while (cursor < bodyEnd) {
    const headingIndex = findNextHeading(lines, cursor, bodyEnd);
    if (headingIndex === -1) {
      break;
    }

    const nextHeadingIndex = findNextHeading(lines, headingIndex + 1, bodyEnd);
    const endExclusive = nextHeadingIndex === -1 ? bodyEnd : nextHeadingIndex;
    const heading = parseSectionHeading(lines[headingIndex]);

    sections.push({
      heading,
      lines: lines.slice(headingIndex, endExclusive)
    });

    cursor = endExclusive;
  }

  return {
    headerLines: lines.slice(0, firstHeadingIndex),
    sections,
    footerLines: footerIndex === -1 ? [] : lines.slice(footerIndex)
  };
}

function parseUgcDelimitedRwrProduct(lines) {
  const firstSectionStart = lines.findIndex(looksLikeUgcStart);

  if (firstSectionStart === -1) {
    return {
      headerLines: trimTrailingBlankLines(lines),
      sections: [],
      footerLines: []
    };
  }

  const sections = [];
  let cursor = firstSectionStart;
  let footerLines = [];

  while (cursor < lines.length) {
    const sectionStart = findNextUgcStart(lines, cursor);
    if (sectionStart === -1) {
      footerLines = lines.slice(cursor);
      break;
    }

    const delimiterIndex = findNextDelimiter(lines, sectionStart);
    const endExclusive = delimiterIndex === -1 ? lines.length : delimiterIndex + 1;
    const sectionLines = lines.slice(sectionStart, endExclusive);
    const heading = parseUgcDelimitedSectionHeading(sectionLines);

    if (heading) {
      sections.push({
        heading,
        lines: sectionLines
      });
    }

    if (delimiterIndex === -1) {
      break;
    }

    cursor = delimiterIndex + 1;
  }

  return {
    headerLines: lines.slice(0, firstSectionStart),
    sections,
    footerLines
  };
}

export function normalizeSectionName(value) {
  return normalizeComparableText(String(value ?? '').replace(/^\.+|\.+$/g, ''));
}

function findNextHeading(lines, startIndex, endIndex) {
  for (let index = startIndex; index < endIndex; index += 1) {
    if (isSectionHeading(lines[index])) {
      return index;
    }
  }
  return -1;
}

function findNextUgcStart(lines, startIndex) {
  for (let index = startIndex; index < lines.length; index += 1) {
    if (looksLikeUgcStart(lines[index])) {
      return index;
    }
  }
  return -1;
}

function findNextDelimiter(lines, startIndex) {
  for (let index = startIndex; index < lines.length; index += 1) {
    if (lines[index].trim() === '$$') {
      return index;
    }
  }
  return -1;
}

function parseUgcDelimitedSectionHeading(sectionLines) {
  const ugcLines = extractLeadingUgcLines(sectionLines);
  for (const line of sectionLines.slice(ugcLines.length)) {
    const trimmed = line.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return '';
}

function isSectionHeading(line) {
  return SECTION_HEADING_PATTERN.test(line);
}

function parseSectionHeading(line) {
  return line.match(SECTION_HEADING_PATTERN)?.[1]?.trim() ?? line.trim();
}
