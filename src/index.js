import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { NwsClient } from './nwsClient.js';
import { PrintHistoryStore } from './printHistoryStore.js';
import { decideShouldPrint, recordPrintDecision } from './printPolicy.js';
import { createProductRegistry } from './productRegistry.js';
import { SeenStore } from './seenStore.js';
import { extractProductExpiration, formatExpirationDate } from './text/expiration.js';
import { printToWire } from './wirePrinter.js';

export async function pollOnce({ config, client, registry, seenStore, printHistoryStore, printer = printToWire }) {
  await seenStore.load();
  await printHistoryStore?.load();

  const cutoff = Date.now() - Number(config.lookbackMinutes ?? 720) * 60 * 1000;
  const baselineCurrentPoll = shouldBaselineCurrentPoll(config, seenStore);
  let forwarded = 0;
  let inspected = 0;
  let shouldPrintCount = 0;

  for (const productType of registry.productTypes()) {
    const products = await client.listProducts(productType, config.office);
    const candidates = products
      .filter((product) => isWithinLookback(product.issuanceTime, cutoff))
      .sort((a, b) => compareTimes(a.issuanceTime, b.issuanceTime));

    if (baselineCurrentPoll) {
      seenStore.addMany(candidates.map((product) => product.id));
      continue;
    }

    for (const productMeta of candidates) {
      if (seenStore.has(productMeta.id)) {
        continue;
      }

      inspected += 1;
      const product = await client.getProduct(productMeta.url ?? productMeta.id);
      product.productCode ??= productType;
      const handler = registry.getHandler(productType);
      const trimmedText = handler?.handle(product);

      if (trimmedText) {
        const productId = product.id || productMeta.id;
        const issuanceTime = product.issuanceTime || productMeta.issuanceTime;
        const textProductType = product.productCode || productType;
        const expirationDate = resolveExpirationDate(product, trimmedText, issuanceTime);
        const printDecision = decideShouldPrint({
          productType: textProductType,
          issuanceTime,
          config,
          historyStore: printHistoryStore
        });

        await printer(trimmedText, {
          productId,
          productCode: textProductType,
          textProductType,
          expirationDate: formatExpirationDate(expirationDate),
          shouldPrint: printDecision.shouldPrint,
          printPolicyReason: printDecision.printPolicyReason,
          issuanceTime
        });

        recordPrintDecision(printHistoryStore, printDecision, productId);
        forwarded += 1;
        if (printDecision.shouldPrint) {
          shouldPrintCount += 1;
        }
      }

      seenStore.add(productMeta.id);
    }
  }

  if (baselineCurrentPoll) {
    seenStore.markStartupBaselineComplete?.();
  }

  await seenStore.save();
  await printHistoryStore?.save();
  return { inspected, forwarded, shouldPrint: shouldPrintCount };
}

export async function run() {
  const config = await loadConfig();
  validateConfig(config);

  const client = new NwsClient({
    baseUrl: config.apiBaseUrl,
    userAgent: config.userAgent
  });
  const registry = createProductRegistry(config);
  const seenStore = new SeenStore(config.stateFile);
  const printHistoryStore = new PrintHistoryStore(config.printing?.stateFile ?? '.state/print-history.json');
  const once = process.argv.includes('--once');

  console.log(`Watching NWS ${config.office} products: ${registry.productTypes().join(', ')}`);
  console.log(`Forecast area: ${config.forecastArea.name ?? config.forecastArea.ugcCodes.join(', ')}`);

  const executePoll = async () => {
    try {
      const result = await pollOnce({ config, client, registry, seenStore, printHistoryStore });
      console.log(`${new Date().toISOString()} inspected=${result.inspected} forwarded=${result.forwarded} shouldPrint=${result.shouldPrint}`);
    } catch (error) {
      console.error(`${new Date().toISOString()} poll failed`, error);
    }
  };

  await executePoll();

  if (once) {
    return;
  }

  setInterval(executePoll, config.pollIntervalMs);
}

function validateConfig(config) {
  if (!config.office) {
    throw new Error('config.office is required');
  }

  if (!config.userAgent || config.userAgent.includes('replace-with-contact')) {
    console.warn('Set config.userAgent or NWW_USER_AGENT to a unique value with contact info for NWS API requests.');
  }

  if (!config.forecastArea?.ugcCodes?.length && !config.forecastArea?.names?.length && !config.forecastArea?.name) {
    throw new Error('Configure forecastArea.ugcCodes and/or forecastArea.names');
  }

  if (!['always', 'stateful', 'never'].includes(config.startupLookbackMode)) {
    throw new Error('config.startupLookbackMode must be "always", "stateful", or "never"');
  }
}

function shouldBaselineCurrentPoll(config, seenStore) {
  if (seenStore.startupBaselineComplete) {
    return false;
  }

  switch (config.startupLookbackMode ?? normalizeLegacyStartupMode(config.processExistingOnStartup)) {
    case 'always':
      return false;
    case 'stateful':
      return !seenStore.existed;
    case 'never':
      return true;
    default:
      throw new Error('config.startupLookbackMode must be "always", "stateful", or "never"');
  }
}

function normalizeLegacyStartupMode(value) {
  return value === true ? 'always' : 'stateful';
}

function isWithinLookback(issuanceTime, cutoff) {
  if (!issuanceTime) {
    return true;
  }

  const issuedAt = Date.parse(issuanceTime);
  if (!Number.isFinite(issuedAt)) {
    return true;
  }

  return issuedAt >= cutoff;
}

function compareTimes(left, right) {
  return (Date.parse(left) || 0) - (Date.parse(right) || 0);
}

function resolveExpirationDate(product, trimmedText, issuanceTime) {
  const apiExpiration = parseDate(product.expirationTime);
  return apiExpiration ?? extractProductExpiration(trimmedText, issuanceTime);
}

function parseDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
