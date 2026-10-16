# NationalWxWire

NationalWxWire polls National Weather Service text products for a configured forecast office, trims matching products to a configured forecast area, and passes the final string to `printToWire()`.

The default configuration watches `LWX` products for Eastern Loudoun. Public forecast products use public zone `VAZ506`; many warning products use county code `VAC107`, so both are included by default.

## Requirements

- Node.js 20 or newer.
- Project dependencies installed with `npm install`.
- A real NWS API `User-Agent` with contact information. Set this in `config/default.json` or with `NWW_USER_AGENT`.

## Run

```powershell
node src/index.js
```

Run one poll cycle and exit:

```powershell
node src/index.js --once
```

On some Windows Node installations, HTTPS requests may need the OS certificate store:

```powershell
node --use-system-ca src/index.js
```

If `npm` is working locally, the equivalent scripts are:

```powershell
npm start
npm run once
npm test
```

## Configuration

Edit `config/default.json`, or point at another file with `NWW_CONFIG`.

Key fields:

- `office`: NWS text product issuing office, such as `LWX`.
- `pollIntervalMs`: polling interval.
- `lookbackMinutes`: maximum product age by issuance time considered during a poll.
- `forecastArea.ugcCodes`: UGC zone/county codes that identify your area.
- `forecastArea.names`: area names used as a fallback text match.
- `products.enabled`: logical handler groups to load.
- `products.wwa.productTypes`: WWA text product type IDs to poll, such as `SVR`, `TOR`, `FFW`, `WSW`, and `NPW`.
- `products.wwa.vtecCodes`: optional VTEC phenomena/significance filters such as `SV.W`, `TO.W`, or `FF.A`. Leave empty to include all configured WWA product types.
- `products.rwr.primarySections`: RWR section headings to keep, defaulting to `WASHINGTON METRO`.
- `products.rwr.alwaysIncludeSections`: RWR sections always kept, defaulting to `OTHER REGIONAL OBSERVATIONS`.
- `startupLookbackMode`: controls how products already present at startup are handled. Use `always`, `stateful`, or `never`.
- `printing.defaultShouldPrint`: default physical-print recommendation for products without a product-specific policy.
- `printing.products`: product-specific physical-print policies. The default config marks every product as printable except `ZFP` and `RWR`, which are limited by local time windows.

Startup lookback modes:

- `always`: process unseen products in the current `lookbackMinutes` window, even when no seen-products state exists.
- `stateful`: if `.state/seen-products.json` exists, process unseen products; if it does not exist, baseline current products first and only process newly issued products afterward.
- `never`: baseline products present on app startup even if state exists, then process newly issued products afterward.

The old boolean `processExistingOnStartup` is still accepted for compatibility: `true` maps to `always`, and `false` maps to `stateful`.

The configured physical-print policy forwards every trimmed product to `printToWire()`, but sets `shouldPrint` like this:

- `ZFP`: once in the configured morning window and once in the configured evening window.
- `RWR`: not physically printed when configured with `mode: "never"`.
- All other configured products: every received product.

Print-window history is stored in `.state/print-history.json` so the app remembers per-window limits across restarts.

Environment overrides:

```powershell
$env:NWW_OFFICE = "LWX"
$env:NWW_USER_AGENT = "NationalWxWire/0.1 (you@example.com)"
$env:NWW_FORECAST_AREA_UGC = "VAZ506,VAC107"
$env:NWW_FORECAST_AREA_NAMES = "Eastern Loudoun"
$env:NWW_WWA_PRODUCT_TYPES = "TOR,SVR,FFW,WSW,NPW"
$env:NWW_WWA_VTEC_CODES = "TO.W,SV.W,FF.W"
$env:NWW_STARTUP_LOOKBACK_MODE = "never"
```

## Product Handling

Segmented products (`HWO`, `ZFP`, `SVS`, `SPS`, and configured WWA product types) are parsed by UGC segment and trimmed to matching segments while preserving the product header, selected segment body, `$$` delimiter, and footer.

`RWR` uses a section handler instead of UGC matching. It keeps configured named sections, with `WASHINGTON METRO` and `OTHER REGIONAL OBSERVATIONS` enabled by default.

To add another product later, add a handler under `src/handlers/` and register it in `src/productRegistry.js`.

## Wire Line Wrapping

NWS products arrive with source line wrapping up to 69 characters. Before sending physically printed messages through `printLineWrapped()`, [src/wirePrinter.js](src/wirePrinter.js) calls:

```js
import { unwrapNwsLineWrappedText } from './text/unlineWrap.js';

const wireText = unwrapNwsLineWrappedText(productText);
```

The unwrapping function joins wrapped narrative lines back into paragraphs so they can be rewrapped to 48 characters. It preserves intentional line breaks for blank lines, product headers, UGC/VTEC lines, headlines, section headings, `$$`/`&&`, warning coded lines such as `LAT...LON`, and tabular observation rows such as RWR station data.

## Wire Printer Hook

Replace the stub in `src/wirePrinter.js`:

```js
export async function printToWire(productText, context = {}) {
  const {
    textProductType,
    expirationDate,
    shouldPrint
  } = context;

  // Send productText and metadata to your downstream pipeline here.
}
```

`productText` is the final trimmed string. The three main pipeline metadata fields are:

- `textProductType`: short product code such as `ZFP`, `RWR`, `HWO`, or `SVR`.
- `expirationDate`: ISO timestamp string when an expiration can be parsed, otherwise `null`.
- `shouldPrint`: boolean recommendation for downstream thermal-printer endpoints.

The context also includes `productId`, `productCode`, `issuanceTime`, and `printPolicyReason`.

## Tests

```powershell
node --test
```
