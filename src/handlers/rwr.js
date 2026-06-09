import { trimRwrProduct } from '../text/rwrProduct.js';

export function createRwrHandler(config) {
  return {
    productTypes: ['RWR'],

    handle(product) {
      return trimRwrProduct(product.productText, {
        primarySections: config.products?.rwr?.primarySections ?? ['WASHINGTON METRO'],
        alwaysIncludeSections: config.products?.rwr?.alwaysIncludeSections ?? ['OTHER REGIONAL OBSERVATIONS']
      });
    }
  };
}
