const DEFAULT_RETRY_DELAYS_MS = [1000, 3000, 5000];

export class NwsClient {
  constructor({ baseUrl, userAgent, retryDelaysMs = DEFAULT_RETRY_DELAYS_MS }) {
    this.baseUrl = trimTrailingSlash(baseUrl);
    this.userAgent = userAgent;
    this.retryDelaysMs = retryDelaysMs;
  }

  async listProducts(type, office) {
    const data = await this.requestJson(`/products/types/${encodeURIComponent(type)}/locations/${encodeURIComponent(office)}`);
    return normalizeProductList(data, type);
  }

  async getProduct(productRef) {
    const data = await this.requestJson(productRef);
    return normalizeProductDetail(data);
  }

  async requestJson(pathOrUrl) {
    const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${this.baseUrl}${pathOrUrl}`;
    let lastError;

    for (let attempt = 0; attempt <= this.retryDelaysMs.length; attempt += 1) {
      try {
        const response = await fetch(url, {
          headers: {
            'Accept': 'application/geo+json, application/ld+json;q=0.9, application/json;q=0.8',
            'User-Agent': this.userAgent
          }
        });

        if (response.ok) {
          return await response.json();
        }

        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
        const isRetryable = response.status === 429 || response.status >= 500;
        const body = await safeReadBody(response);
        lastError = new Error(`NWS API ${response.status} for ${url}: ${body}`);

        if (!isRetryable || attempt === this.retryDelaysMs.length) {
          throw lastError;
        }

        await delay(retryAfterMs ?? this.retryDelaysMs[attempt]);
      } catch (error) {
        lastError = error;
        if (attempt === this.retryDelaysMs.length) {
          throw lastError;
        }
        await delay(this.retryDelaysMs[attempt]);
      }
    }

    throw lastError;
  }
}

export function normalizeProductList(data, fallbackProductCode) {
  const items = data['@graph'] ?? data.features ?? data.products ?? [];
  return items.map((item) => normalizeProductMeta(item, fallbackProductCode)).filter((item) => item.id || item.url);
}

export function normalizeProductMeta(item, fallbackProductCode) {
  const properties = item.properties ?? item;
  const id = properties.id ?? item.id ?? properties['@id'] ?? item['@id'];
  const url = properties['@id'] ?? item['@id'] ?? (id && String(id).startsWith('http') ? id : undefined);

  return {
    id: String(id ?? url),
    url: url ?? (id ? `/products/${encodeURIComponent(id)}` : undefined),
    productCode: properties.productCode ?? properties.productType ?? fallbackProductCode,
    issuanceTime: properties.issuanceTime ?? properties.issueTime ?? properties.sent,
    expirationTime: properties.expirationTime ?? properties.expires,
    wmoCollectiveId: properties.wmoCollectiveId
  };
}

export function normalizeProductDetail(data) {
  const properties = data.properties ?? data;
  const id = properties.id ?? data.id ?? properties['@id'] ?? data['@id'];

  return {
    id: String(id ?? ''),
    productCode: properties.productCode ?? properties.productType,
    issuanceTime: properties.issuanceTime ?? properties.issueTime ?? properties.sent,
    expirationTime: properties.expirationTime ?? properties.expires,
    productText: properties.productText ?? properties.text ?? data.productText ?? '',
    raw: data
  };
}

function trimTrailingSlash(value) {
  return String(value).replace(/\/+$/, '');
}

function parseRetryAfter(value) {
  if (!value) {
    return undefined;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return seconds * 1000;
  }

  const date = Date.parse(value);
  if (Number.isFinite(date)) {
    return Math.max(0, date - Date.now());
  }

  return undefined;
}

async function safeReadBody(response) {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '<unreadable response body>';
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
