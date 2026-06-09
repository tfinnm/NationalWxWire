import assert from 'node:assert/strict';
import test from 'node:test';
import { trimRwrProduct } from '../src/text/rwrProduct.js';
import { parseSegmentedProduct, trimSegmentedProduct } from '../src/text/segmentedProduct.js';
import { segmentHasAllowedVtecCode } from '../src/text/segmentedProduct.js';

test('expands UGC ranges and trims HWO-style products to Eastern Loudoun', () => {
  const product = `104
FLUS41 KLWX 070721
HWOLWX

Hazardous Weather Outlook
National Weather Service Baltimore MD/Washington DC
321 AM EDT Sun Jun 7 2026

ANZ530>543-DCZ001-MDZ008-011-013-014-016>018-504-506-508-
VAZ053>057-527-080730-
District of Columbia-Fairfax-Arlington/Falls Church/Alexandria-
321 AM EDT Sun Jun 7 2026

Not the right segment.

$$

MDZ003>006-503-505-507-VAZ025>031-036>040-050-051-501-502-505>508-
526-WVZ050>053-055-080730-
Washington-Frederick-Carroll-Northern Baltimore-
Southern Fauquier-Western Loudoun-Eastern Loudoun-
Northern Virginia Blue Ridge-Central Virginia Blue Ridge-
321 AM EDT Sun Jun 7 2026

This is the Eastern Loudoun segment.

$$

MDZ501-502-509-510-VAZ503-504-WVZ501>506-080730-
Extreme Western Allegany-Central and Eastern Allegany-
321 AM EDT Sun Jun 7 2026

Not this segment.

$$

DHOF
`;

  const parsed = parseSegmentedProduct(product);
  assert.equal(parsed.segments.length, 3);
  assert.ok(parsed.segments[1].ugcCodes.includes('VAZ506'));

  const trimmed = trimSegmentedProduct(product, {
    area: {
      name: 'Eastern Loudoun',
      ugcCodes: ['VAZ506'],
      names: ['Eastern Loudoun']
    }
  });

  assert.match(trimmed, /^104\nFLUS41 KLWX/m);
  assert.match(trimmed, /This is the Eastern Loudoun segment/);
  assert.match(trimmed, /DHOF/);
  assert.doesNotMatch(trimmed, /Not the right segment/);
  assert.doesNotMatch(trimmed, /Extreme Western Allegany/);
});

test('WWA segment predicates filter allowed VTEC codes', () => {
  const product = `WUUS51 KLWX 071900
SVRLWX

VAC107-071945-
/O.NEW.KLWX.SV.W.0001.260607T1900Z-260607T1945Z/
Loudoun VA-

Severe thunderstorm warning text.

$$

VAC059-071945-
/O.NEW.KLWX.FF.W.0002.260607T1900Z-260607T1945Z/
Fairfax VA-

Flash flood warning text.

$$
`;

  const trimmed = trimSegmentedProduct(product, {
    area: {
      ugcCodes: ['VAC107'],
      names: ['Loudoun']
    },
    segmentPredicate(segment) {
      return segmentHasAllowedVtecCode(segment, new Set(['SV.W']));
    }
  });

  assert.match(trimmed, /Severe thunderstorm warning text/);
  assert.doesNotMatch(trimmed, /Flash flood warning text/);
});

test('RWR trimming keeps configured section and other regional observations', () => {
  const product = `ASUS41 KLWX 071910
RWRLWX

REGIONAL WEATHER ROUNDUP
NATIONAL WEATHER SERVICE BALTIMORE MD/WASHINGTON DC
300 PM EDT SUN JUN 7 2026

...WASHINGTON METRO...
CITY           SKY/WX
DULLES         SUNNY

...BALTIMORE METRO...
BWI            CLOUDY

...OTHER REGIONAL OBSERVATIONS...
CITY           SKY/WX
WINCHESTER     PTCLDY

$$
`;

  const trimmed = trimRwrProduct(product, {
    primarySections: ['WASHINGTON METRO'],
    alwaysIncludeSections: ['OTHER REGIONAL OBSERVATIONS']
  });

  assert.match(trimmed, /DULLES/);
  assert.match(trimmed, /WINCHESTER/);
  assert.doesNotMatch(trimmed, /BWI/);
  assert.match(trimmed, /\$\$/);
});

test('RWR trimming supports UGC-delimited live product sections', () => {
  const product = `000
ASUS41 KLWX 071910
RWRLWX

REGIONAL WEATHER ROUNDUP
NATIONAL WEATHER SERVICE BALTIMORE MD/WASHINGTON DC
300 PM EDT SUN JUN 07 2026

DCZ001-MDZ009-015-VAZ040>042-051-053>054-072000-
WASHINGTON METRO
  
CITY           SKY/WX    TMP DP  RH WIND       PRES   REMARKS
DULLES         MOSUNNY   89  61  38 NW8G20    29.88F
LEESBURG*      MOSUNNY   88  66  48 NW14G20   29.90F

$$

MDZ006>007-011-014-072000-
BALTIMORE METRO
  
CITY           SKY/WX    TMP DP  RH WIND       PRES   REMARKS
BWI AIRPORT    MOSUNNY   90  60  36 W16G25    29.85F

$$

NCZ024-NYZ072-PAZ021-071-VAZ022-071-072000-
OTHER REGIONAL OBSERVATIONS
  
CITY           SKY/WX    TMP DP  RH WIND       PRES   REMARKS
NEW YORK CITY  LGT RAIN  73  62  68 VRB5G17   29.83R
ROANOKE        MOSUNNY   89  62  40 W12G20    29.99F

$$
`;

  const trimmed = trimRwrProduct(product, {
    primarySections: ['WASHINGTON METRO'],
    alwaysIncludeSections: ['OTHER REGIONAL OBSERVATIONS']
  });

  assert.match(trimmed, /WASHINGTON METRO/);
  assert.match(trimmed, /DULLES/);
  assert.match(trimmed, /OTHER REGIONAL OBSERVATIONS/);
  assert.match(trimmed, /ROANOKE/);
  assert.doesNotMatch(trimmed, /BALTIMORE METRO/);
  assert.doesNotMatch(trimmed, /BWI AIRPORT/);
});
