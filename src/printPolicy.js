const DEFAULT_TIME_ZONE = 'America/New_York';

export function decideShouldPrint({ productType, issuanceTime, config, historyStore, now = new Date() }) {
  const printingConfig = config.printing ?? {};
  const normalizedType = String(productType ?? '').trim().toUpperCase();
  const productPolicy = findProductPolicy(printingConfig.products, normalizedType);

  if (!productPolicy) {
    return {
      shouldPrint: printingConfig.defaultShouldPrint !== false,
      printPolicyReason: 'default'
    };
  }

  const mode = productPolicy.mode ?? (Array.isArray(productPolicy.windows) ? 'windowed' : 'always');

  if (productPolicy.shouldPrint === false || mode === 'never') {
    return {
      shouldPrint: false,
      printPolicyReason: 'disabled'
    };
  }

  if (productPolicy.shouldPrint === true || mode === 'always') {
    return {
      shouldPrint: true,
      printPolicyReason: 'always'
    };
  }

  if (mode !== 'windowed') {
    return {
      shouldPrint: printingConfig.defaultShouldPrint !== false,
      printPolicyReason: `unknown policy mode: ${mode}`
    };
  }

  const referenceDate = parseDate(issuanceTime) ?? now;
  const timeZone = productPolicy.timeZone ?? printingConfig.timeZone ?? DEFAULT_TIME_ZONE;
  const localTime = getLocalTimeParts(referenceDate, timeZone);
  const matchingWindow = (productPolicy.windows ?? []).find((window) => isWithinWindow(localTime.minutes, window));

  if (!matchingWindow) {
    return {
      shouldPrint: false,
      printPolicyReason: 'outside configured print windows'
    };
  }

  const policyKey = buildPolicyKey(normalizedType, matchingWindow, localTime);
  const maxPerWindow = Number(matchingWindow.maxPerWindow ?? productPolicy.maxPerWindow ?? 1);
  const used = historyStore?.count(policyKey) ?? 0;
  const shouldPrint = used < maxPerWindow;

  return {
    shouldPrint,
    policyKey,
    printPolicyReason: shouldPrint
      ? `within ${matchingWindow.name ?? 'configured'} window`
      : `${matchingWindow.name ?? 'configured'} window limit reached`
  };
}

export function recordPrintDecision(historyStore, decision, productId) {
  if (decision?.shouldPrint && decision.policyKey) {
    historyStore?.record(decision.policyKey, productId);
  }
}

function findProductPolicy(products, productType) {
  for (const [key, policy] of Object.entries(products ?? {})) {
    if (key.toUpperCase() === productType) {
      return policy;
    }
  }
  return undefined;
}

function parseDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : undefined;
}

function getLocalTimeParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);

  return {
    year,
    month,
    day,
    minutes,
    dateKey: `${parts.year}-${parts.month}-${parts.day}`
  };
}

function isWithinWindow(minutes, window) {
  const start = parseClockTime(window.start ?? '00:00');
  const end = parseClockTime(window.end ?? '24:00');

  if (start <= end) {
    return minutes >= start && minutes < end;
  }

  return minutes >= start || minutes < end;
}

function parseClockTime(value) {
  if (value === '24:00') {
    return 24 * 60;
  }

  const match = String(value).match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid print window time: ${value}`);
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Invalid print window time: ${value}`);
  }

  return hours * 60 + minutes;
}

function buildPolicyKey(productType, window, localTime) {
  return `${productType}:${window.name ?? `${window.start}-${window.end}`}:${getWindowDateKey(window, localTime)}`;
}

function getWindowDateKey(window, localTime) {
  const start = parseClockTime(window.start ?? '00:00');
  const end = parseClockTime(window.end ?? '24:00');
  const crossesMidnight = start > end;

  if (!crossesMidnight || localTime.minutes >= start) {
    return localTime.dateKey;
  }

  const previousDay = new Date(Date.UTC(localTime.year, localTime.month - 1, localTime.day) - 24 * 60 * 60 * 1000);
  return previousDay.toISOString().slice(0, 10);
}
