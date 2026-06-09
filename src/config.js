import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_CONFIG_PATH = path.resolve('config/default.json');

export async function loadConfig(configPath = process.env.NWW_CONFIG || DEFAULT_CONFIG_PATH) {
  const resolvedPath = path.resolve(configPath);
  const raw = await readFile(resolvedPath, 'utf8');
  const config = JSON.parse(raw);
  return applyEnvironmentOverrides(withDefaults(config));
}

function withDefaults(config) {
  const products = {
    enabled: ['WWA', 'HWO', 'ZFP', 'SVS', 'SPS', 'RWR'],
    ...(config.products ?? {}),
    wwa: {
      productTypes: [],
      vtecCodes: [],
      includeSegmentsWithoutVtec: true,
      ...(config.products?.wwa ?? {})
    },
    rwr: {
      primarySections: ['WASHINGTON METRO'],
      alwaysIncludeSections: ['OTHER REGIONAL OBSERVATIONS'],
      ...(config.products?.rwr ?? {})
    }
  };

  const printing = {
    timeZone: 'America/New_York',
    stateFile: '.state/print-history.json',
    defaultShouldPrint: true,
    ...(config.printing ?? {}),
    products: {
      ...(config.printing?.products ?? {})
    }
  };

  return {
    apiBaseUrl: 'https://api.weather.gov',
    pollIntervalMs: 120000,
    lookbackMinutes: 720,
    stateFile: '.state/seen-products.json',
    ...config,
    startupLookbackMode: normalizeStartupLookbackMode(config.startupLookbackMode ?? config.processExistingOnStartup ?? false),
    products,
    printing,
    forecastArea: {
      ugcCodes: [],
      names: [],
      ...(config.forecastArea ?? {})
    }
  };
}

function applyEnvironmentOverrides(config) {
  const env = process.env;
  const next = structuredClone(config);

  if (env.NWW_OFFICE) {
    next.office = env.NWW_OFFICE;
  }

  if (env.NWW_USER_AGENT) {
    next.userAgent = env.NWW_USER_AGENT;
  }

  if (env.NWW_POLL_INTERVAL_MS) {
    next.pollIntervalMs = Number(env.NWW_POLL_INTERVAL_MS);
  }

  if (env.NWW_STARTUP_LOOKBACK_MODE) {
    next.startupLookbackMode = normalizeStartupLookbackMode(env.NWW_STARTUP_LOOKBACK_MODE);
  }

  if (env.NWW_FORECAST_AREA_NAME) {
    next.forecastArea.name = env.NWW_FORECAST_AREA_NAME;
  }

  if (env.NWW_FORECAST_AREA_UGC) {
    next.forecastArea.ugcCodes = splitList(env.NWW_FORECAST_AREA_UGC);
  }

  if (env.NWW_FORECAST_AREA_NAMES) {
    next.forecastArea.names = splitList(env.NWW_FORECAST_AREA_NAMES);
  }

  if (env.NWW_WWA_PRODUCT_TYPES) {
    next.products.wwa.productTypes = splitList(env.NWW_WWA_PRODUCT_TYPES);
  }

  if (env.NWW_WWA_VTEC_CODES) {
    next.products.wwa.vtecCodes = splitList(env.NWW_WWA_VTEC_CODES);
  }

  return next;
}

function splitList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeStartupLookbackMode(value) {
  if (value === true) {
    return 'always';
  }

  if (value === false || value == null) {
    return 'stateful';
  }

  const normalized = String(value).trim().toLowerCase();
  if (['always', 'stateful', 'never'].includes(normalized)) {
    return normalized;
  }

  throw new Error(`Invalid startupLookbackMode: ${value}. Use "always", "stateful", or "never".`);
}
