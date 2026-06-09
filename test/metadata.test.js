import assert from 'node:assert/strict';
import test from 'node:test';
import { pollOnce } from '../src/index.js';
import { decideShouldPrint } from '../src/printPolicy.js';
import { extractProductExpiration, formatExpirationDate } from '../src/text/expiration.js';

test('extracts UGC expiration using issuance month and year', () => {
  const product = `104
FLUS41 KLWX 070721
HWOLWX

MDZ003>006-503-505-507-VAZ025>031-036>040-050-051-501-502-505>508-
526-WVZ050>053-055-080730-
Southern Fauquier-Western Loudoun-Eastern Loudoun-
321 AM EDT Sun Jun 7 2026

Hazardous weather outlook text.

$$
`;

  const expiration = extractProductExpiration(product, '2026-06-07T07:21:00Z');
  assert.equal(formatExpirationDate(expiration), '2026-06-08T07:30:00.000Z');
});

test('extracts VTEC expiration from warning products', () => {
  const product = `WUUS51 KLWX 071900
SVRLWX

VAC107-071945-
/O.NEW.KLWX.SV.W.0001.260607T1900Z-260607T1945Z/
Loudoun VA-

Severe thunderstorm warning text.

$$
`;

  const expiration = extractProductExpiration(product, '2026-06-07T19:00:00Z');
  assert.equal(formatExpirationDate(expiration), '2026-06-07T19:45:00.000Z');
});

test('windowed print policy limits products per configured local window', () => {
  const config = {
    printing: {
      timeZone: 'America/New_York',
      defaultShouldPrint: true,
      products: {
        ZFP: {
          mode: 'windowed',
          windows: [
            {
              name: 'morning',
              start: '05:00',
              end: '10:00',
              maxPerWindow: 1
            }
          ]
        }
      }
    }
  };

  const unusedHistory = { count: () => 0 };
  const usedHistory = { count: () => 1 };

  assert.equal(
    decideShouldPrint({
      productType: 'ZFP',
      issuanceTime: '2026-06-08T12:00:00Z',
      config,
      historyStore: unusedHistory
    }).shouldPrint,
    true
  );

  assert.equal(
    decideShouldPrint({
      productType: 'ZFP',
      issuanceTime: '2026-06-08T12:00:00Z',
      config,
      historyStore: usedHistory
    }).shouldPrint,
    false
  );

  assert.equal(
    decideShouldPrint({
      productType: 'ZFP',
      issuanceTime: '2026-06-08T16:00:00Z',
      config,
      historyStore: unusedHistory
    }).shouldPrint,
    false
  );
});

test('products without a specific print policy use the default', () => {
  const decision = decideShouldPrint({
    productType: 'HWO',
    issuanceTime: '2026-06-08T12:00:00Z',
    config: {
      printing: {
        defaultShouldPrint: true,
        products: {}
      }
    }
  });

  assert.equal(decision.shouldPrint, true);
});

test('pollOnce passes product type, expiration date, and shouldPrint to printToWire', async () => {
  const productText = `000
FPUS51 KLWX 081000
ZFPLWX

VAZ506-081400-
Eastern Loudoun-
600 AM EDT Mon Jun 8 2026

Forecast text.

$$
`;
  const contexts = [];

  await pollOnce({
    config: {
      office: 'LWX',
      lookbackMinutes: 10000000,
      processExistingOnStartup: true,
      printing: {
        timeZone: 'America/New_York',
        defaultShouldPrint: true,
        products: {
          ZFP: {
            mode: 'windowed',
            windows: [
              {
                name: 'morning',
                start: '05:00',
                end: '10:00',
                maxPerWindow: 1
              }
            ]
          }
        }
      }
    },
    client: {
      async listProducts() {
        return [
          {
            id: 'product-1',
            url: '/products/product-1',
            issuanceTime: '2026-06-08T10:00:00Z'
          }
        ];
      },
      async getProduct() {
        return {
          id: 'product-1',
          productCode: 'ZFP',
          issuanceTime: '2026-06-08T10:00:00Z',
          productText
        };
      }
    },
    registry: {
      productTypes() {
        return ['ZFP'];
      },
      getHandler() {
        return {
          handle(product) {
            return product.productText;
          }
        };
      }
    },
    seenStore: {
      existed: true,
      async load() {},
      has() {
        return false;
      },
      add() {},
      async save() {}
    },
    printHistoryStore: {
      async load() {},
      count() {
        return 0;
      },
      record() {},
      async save() {}
    },
    async printer(_text, context) {
      contexts.push(context);
    }
  });

  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].textProductType, 'ZFP');
  assert.equal(contexts[0].expirationDate, '2026-06-08T14:00:00.000Z');
  assert.equal(contexts[0].shouldPrint, true);
});

test('startupLookbackMode always processes the current lookback without state', async () => {
  const harness = createPollHarness({
    startupLookbackMode: 'always',
    stateExisted: false
  });

  const result = await harness.poll(['product-1']);

  assert.equal(result.forwarded, 1);
  assert.deepEqual(harness.contexts.map((context) => context.productId), ['product-1']);
});

test('startupLookbackMode stateful baselines once when state is missing', async () => {
  const harness = createPollHarness({
    startupLookbackMode: 'stateful',
    stateExisted: false
  });

  const firstResult = await harness.poll(['product-1']);
  const secondResult = await harness.poll(['product-1', 'product-2']);

  assert.equal(firstResult.forwarded, 0);
  assert.equal(secondResult.forwarded, 1);
  assert.deepEqual(harness.contexts.map((context) => context.productId), ['product-2']);
});

test('startupLookbackMode stateful processes unseen products when state exists', async () => {
  const harness = createPollHarness({
    startupLookbackMode: 'stateful',
    stateExisted: true
  });

  const result = await harness.poll(['product-1']);

  assert.equal(result.forwarded, 1);
  assert.deepEqual(harness.contexts.map((context) => context.productId), ['product-1']);
});

test('startupLookbackMode never baselines current products even when state exists', async () => {
  const harness = createPollHarness({
    startupLookbackMode: 'never',
    stateExisted: true
  });

  const firstResult = await harness.poll(['product-1']);
  const secondResult = await harness.poll(['product-1', 'product-2']);

  assert.equal(firstResult.forwarded, 0);
  assert.equal(secondResult.forwarded, 1);
  assert.deepEqual(harness.contexts.map((context) => context.productId), ['product-2']);
});

function createPollHarness({ startupLookbackMode, stateExisted }) {
  const contexts = [];
  const seen = new Set();
  const productText = `000
FPUS51 KLWX 081000
ZFPLWX

VAZ506-081400-
Eastern Loudoun-
600 AM EDT Mon Jun 8 2026

Forecast text.

$$
`;

  const seenStore = {
    existed: stateExisted,
    startupBaselineComplete: false,
    async load() {},
    has(productId) {
      return seen.has(productId);
    },
    add(productId) {
      seen.add(productId);
    },
    addMany(productIds) {
      for (const productId of productIds) {
        this.add(productId);
      }
    },
    markStartupBaselineComplete() {
      this.startupBaselineComplete = true;
    },
    async save() {
      this.existed = true;
    }
  };

  return {
    contexts,
    async poll(productIds) {
      return pollOnce({
        config: {
          office: 'LWX',
          lookbackMinutes: 10000000,
          startupLookbackMode,
          printing: {
            defaultShouldPrint: true,
            products: {}
          }
        },
        client: {
          async listProducts() {
            return productIds.map((productId, index) => ({
              id: productId,
              url: `/products/${productId}`,
              issuanceTime: `2026-06-08T10:0${index}:00Z`
            }));
          },
          async getProduct(productRef) {
            const productId = productRef.split('/').at(-1);
            return {
              id: productId,
              productCode: 'ZFP',
              issuanceTime: '2026-06-08T10:00:00Z',
              productText
            };
          }
        },
        registry: {
          productTypes() {
            return ['ZFP'];
          },
          getHandler() {
            return {
              handle(product) {
                return product.productText;
              }
            };
          }
        },
        seenStore,
        printHistoryStore: {
          async load() {},
          count() {
            return 0;
          },
          record() {},
          async save() {}
        },
        async printer(_text, context) {
          contexts.push(context);
        }
      });
    }
  };
}
