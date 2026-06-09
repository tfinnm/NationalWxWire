import { linesToText, normalizeNewlines, trimTrailingBlankLines } from './normalization.js';
import { expandUgcCodes, extractLeadingUgcLines, looksLikeUgcStart, segmentMatchesArea } from './ugc.js';
import { extractVtecCodes } from './vtec.js';

export function trimSegmentedProduct(productText, { area, segmentPredicate = () => true } = {}) {
  const parsed = parseSegmentedProduct(productText);
  if (parsed.segments.length === 0) {
    return fallbackWholeProductMatch(productText, area) ? normalizeNewlines(productText) : null;
  }

  const selectedSegments = parsed.segments.filter((segment) => {
    return segmentMatchesArea(segment, area) && segmentPredicate(segment);
  });

  if (selectedSegments.length === 0) {
    return null;
  }

  return composeSegmentedProduct(parsed.headerLines, selectedSegments, parsed.footerLines);
}

export function parseSegmentedProduct(productText) {
  const lines = normalizeNewlines(productText).split('\n');
  const firstSegmentStart = lines.findIndex(looksLikeUgcStart);

  if (firstSegmentStart === -1) {
    return {
      headerLines: trimTrailingBlankLines(lines),
      segments: [],
      footerLines: []
    };
  }

  const headerLines = lines.slice(0, firstSegmentStart);
  const segments = [];
  let cursor = firstSegmentStart;
  let footerLines = [];

  while (cursor < lines.length) {
    const segmentStart = findNextUgcStart(lines, cursor);
    if (segmentStart === -1) {
      footerLines = lines.slice(cursor);
      break;
    }

    const segmentEnd = findNextSegmentDelimiter(lines, segmentStart);
    const endExclusive = segmentEnd === -1 ? lines.length : segmentEnd + 1;
    const segmentLines = lines.slice(segmentStart, endExclusive);
    const ugcLines = extractLeadingUgcLines(segmentLines);

    segments.push({
      lines: segmentLines,
      ugcLines,
      ugcCodes: expandUgcCodes(ugcLines),
      vtecCodes: extractVtecCodes(segmentLines.join('\n'))
    });

    if (segmentEnd === -1) {
      break;
    }

    cursor = segmentEnd + 1;
  }

  return {
    headerLines,
    segments,
    footerLines
  };
}

export function composeSegmentedProduct(headerLines, segments, footerLines) {
  const output = [...trimTrailingBlankLines(headerLines), ''];

  for (const segment of segments) {
    if (output.length > 0 && output[output.length - 1] !== '') {
      output.push('');
    }
    output.push(...trimTrailingBlankLines(segment.lines));
    output.push('');
  }

  const trimmedFooter = trimTrailingBlankLines(footerLines);
  if (trimmedFooter.length > 0) {
    if (output[output.length - 1] !== '') {
      output.push('');
    }
    output.push(...trimmedFooter);
  }

  return linesToText(output);
}

export function segmentHasAllowedVtecCode(segment, allowedVtecCodes, { includeSegmentsWithoutVtec = true } = {}) {
  if (!allowedVtecCodes || allowedVtecCodes.size === 0) {
    return true;
  }

  if (segment.vtecCodes.length === 0) {
    return includeSegmentsWithoutVtec;
  }

  return segment.vtecCodes.some((code) => allowedVtecCodes.has(code));
}

function fallbackWholeProductMatch(productText, area) {
  const syntheticSegment = {
    lines: normalizeNewlines(productText).split('\n'),
    ugcCodes: [],
    vtecCodes: []
  };
  return segmentMatchesArea(syntheticSegment, area);
}

function findNextUgcStart(lines, startIndex) {
  for (let index = startIndex; index < lines.length; index += 1) {
    if (looksLikeUgcStart(lines[index])) {
      return index;
    }
  }
  return -1;
}

function findNextSegmentDelimiter(lines, startIndex) {
  for (let index = startIndex; index < lines.length; index += 1) {
    if (lines[index].trim() === '$$') {
      return index;
    }
  }
  return -1;
}
