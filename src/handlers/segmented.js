import { trimSegmentedProduct } from '../text/segmentedProduct.js';

export function createSegmentedProductHandler(productType, config) {
  return {
    productTypes: [productType],

    handle(product) {
      return trimSegmentedProduct(product.productText, {
        area: config.forecastArea
      });
    }
  };
}
