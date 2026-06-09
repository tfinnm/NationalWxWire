const VTEC_PATTERN = /\/[A-Z]\.[A-Z]{3}\.[A-Z0-9]{4}\.([A-Z]{2})\.([A-Z])\./g;

export function extractVtecCodes(text) {
  const codes = new Set();
  for (const match of String(text ?? '').matchAll(VTEC_PATTERN)) {
    codes.add(`${match[1]}.${match[2]}`);
  }
  return [...codes];
}

export function normalizeVtecCode(code) {
  const value = String(code ?? '').trim().toUpperCase();
  if (!value) {
    return '';
  }

  if (/^[A-Z]{2}\.[A-Z]$/.test(value)) {
    return value;
  }

  if (/^[A-Z]{3}$/.test(value)) {
    return `${value.slice(0, 2)}.${value.slice(2)}`;
  }

  return value;
}

export function normalizeProductCode(code) {
  return String(code ?? '').trim().toUpperCase();
}
