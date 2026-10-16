const DEFAULT_WIRE_WIDTH = 48;

export function wrapTextForWire(text, width = DEFAULT_WIRE_WIDTH) {
  return String(text ?? '')
    .split(/\r?\n/)
    .flatMap((line) => wrapLineForWire(line, width));
}

export function wrapLineForWire(line, width = DEFAULT_WIRE_WIDTH) {
  const wrappedLines = [];
  let remaining = String(line ?? '').replace(/^\s+/, '');

  while (remaining.length > width) {
    const breakPoint = findBreakPoint(remaining, width);

    if (!breakPoint) {
      wrappedLines.push(remaining.slice(0, width));
      remaining = remaining.slice(width).replace(/^\s+/, '');
      continue;
    }

    const segment = remaining.slice(0, breakPoint.segmentEnd);
    wrappedLines.push(segment);
    remaining = remaining.slice(breakPoint.nextStart).replace(/^\s+/, '');
  }

  wrappedLines.push(remaining);
  return wrappedLines;
}

function findBreakPoint(line, width) {
  for (let index = width; index >= 0; index -= 1) {
    const character = line[index];

    if (character === '-' && index < width) {
      return {
        segmentEnd: index + 1,
        nextStart: index + 1
      };
    }

    if (/\s/.test(character ?? '')) {
      return {
        segmentEnd: index,
        nextStart: skipWhitespace(line, index)
      };
    }
  }

  return null;
}

function skipWhitespace(line, startIndex) {
  let index = startIndex;
  while (index < line.length && /\s/.test(line[index])) {
    index += 1;
  }
  return index;
}
