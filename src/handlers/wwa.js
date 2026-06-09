import { segmentHasAllowedVtecCode, trimSegmentedProduct } from '../text/segmentedProduct.js';
import { normalizeProductCode, normalizeVtecCode } from '../text/vtec.js';

export function createWwaHandler(config) {
  const productTypes = (config.products?.wwa?.productTypes ?? []).map(normalizeProductCode);
  const allowedVtecCodes = new Set((config.products?.wwa?.vtecCodes ?? []).map(normalizeVtecCode).filter(Boolean));
  const includeSegmentsWithoutVtec = config.products?.wwa?.includeSegmentsWithoutVtec !== false;

  return {
    productTypes,

    handle(product) {
      return trimSegmentedProduct(product.productText, {
        area: config.forecastArea,
        segmentPredicate(segment) {
          return segmentHasAllowedVtecCode(segment, allowedVtecCodes, { includeSegmentsWithoutVtec });
        }
      });
    }
  };
}
