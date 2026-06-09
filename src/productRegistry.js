import { createSegmentedProductHandler } from './handlers/segmented.js';
import { createRwrHandler } from './handlers/rwr.js';
import { createWwaHandler } from './handlers/wwa.js';

const DEFAULT_SEGMENTED_PRODUCT_TYPES = ['HWO', 'ZFP', 'SVS', 'SPS'];

export function createProductRegistry(config) {
  const enabled = new Set((config.products?.enabled ?? []).map((item) => item.toUpperCase()));
  const handlers = new Map();

  if (enabled.has('WWA')) {
    const wwaHandler = createWwaHandler(config);
    for (const productType of wwaHandler.productTypes) {
      handlers.set(productType, wwaHandler);
    }
  }

  for (const productType of DEFAULT_SEGMENTED_PRODUCT_TYPES) {
    if (enabled.has(productType)) {
      handlers.set(productType, createSegmentedProductHandler(productType, config));
    }
  }

  if (enabled.has('RWR')) {
    handlers.set('RWR', createRwrHandler(config));
  }

  return {
    productTypes() {
      return [...handlers.keys()].sort();
    },

    getHandler(productType) {
      return handlers.get(productType.toUpperCase());
    }
  };
}
