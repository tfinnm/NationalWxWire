import assert from 'node:assert/strict';
import test from 'node:test';
import { unwrapNwsLineWrappedText } from '../src/text/unlineWrap.js';

test('unwraps NWS narrative line wrapping while preserving block breaks', () => {
  const product = `104
FLUS41 KLWX 070721
HWOLWX

Hazardous Weather Outlook
National Weather Service Baltimore MD/Washington DC
321 AM EDT Sun Jun 7 2026

MDZ003>006-503-505-507-VAZ025>031-036>040-050-051-501-502-505>508-
526-WVZ050>053-055-080730-
Southern Fauquier-Western Loudoun-Eastern Loudoun-
321 AM EDT Sun Jun 7 2026

This Hazardous Weather Outlook is for portions of eastern West
Virginia, northern and central Virginia, and central and western
Maryland.

.DAY ONE...Today and Tonight

A strong to severe thunderstorm or two could produce locally
damaging wind gusts this afternoon across the central Shenandoah
Valley into the central Virginia piedmont.

$$
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.match(unwrapped, /104\nFLUS41 KLWX 070721\nHWOLWX/);
  assert.match(unwrapped, /Hazardous Weather Outlook\nNational Weather Service/);
  assert.match(unwrapped, /VAZ025>031-036>040-050-051-501-502-505>508-\n526-WVZ050>053-055-080730-/);
  assert.match(
    unwrapped,
    /This Hazardous Weather Outlook is for portions of eastern West Virginia, northern and central Virginia, and central and western Maryland\./
  );
  assert.match(
    unwrapped,
    /A strong to severe thunderstorm or two could produce locally damaging wind gusts this afternoon across the central Shenandoah Valley into the central Virginia piedmont\./
  );
  assert.match(unwrapped, /\.DAY ONE\.\.\.Today and Tonight\n\nA strong/);
});

test('normalizes NWS CRCRLF line endings before unwrapping', () => {
  const product = 'This Hazardous Weather Outlook is for portions of eastern West\r\r\nVirginia and Maryland.\r\r\n\r\r\n$$\r\r\n';

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.equal(unwrapped, 'This Hazardous Weather Outlook is for portions of eastern West Virginia and Maryland.\n\n$$\n');
});

test('unwraps forecast period text without merging period headers', () => {
  const product = `000
FPUS51 KLWX 081000
ZFPLWX

VAZ506-081400-
Eastern Loudoun-
Including the cities of Gleedsville, Leesburg,
Dulles International Airport, Oak Grove, Sterling Park,
and Countryside
600 AM EDT Mon Jun 8 2026

.THURSDAY...Mostly sunny with a chance of showers and
thunderstorms. Hot with highs in the mid 90s. Chance of rain
40 percent.
.THURSDAY NIGHT...Partly cloudy. Lows in the lower 70s.

$$
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.match(
    unwrapped,
    /Including the cities of Gleedsville, Leesburg, Dulles International Airport, Oak Grove, Sterling Park, and Countryside/
  );
  assert.match(
    unwrapped,
    /\.THURSDAY\.\.\.Mostly sunny with a chance of showers and thunderstorms\. Hot with highs in the mid 90s\. Chance of rain 40 percent\.\n\.THURSDAY NIGHT/
  );
});

test('unwraps HWO area name list wrapping while preserving UGC code line breaks', () => {
  const product = `MDZ003>006-503-505-507-VAZ025>031-036>040-050-051-501-502-505>508-
526-WVZ050>053-055-080730-
Washington-Frederick-Carroll-Northern Baltimore-
Northwest Montgomery-Northwest Howard-Northwest Harford-Augusta-
Rockingham-Shenandoah-Page-Warren-Clarke-Nelson-Albemarle-Greene-
Madison-Rappahannock-Orange-Culpeper-Northern Fauquier-
Southern Fauquier-Western Loudoun-Eastern Loudoun-
Northern Virginia Blue Ridge-Central Virginia Blue Ridge-
Northwest Prince William-Hampshire-Morgan-Berkeley-Jefferson-
Hardy-
321 AM EDT Sun Jun 7 2026
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.match(unwrapped, /MDZ003>006-503-505-507-VAZ025>031-036>040-050-051-501-502-505>508-\n526-WVZ050>053-055-080730-/);
  assert.match(
    unwrapped,
    /Washington-Frederick-Carroll-Northern Baltimore-Northwest Montgomery-Northwest Howard-Northwest Harford-Augusta-Rockingham-Shenandoah-Page-Warren-Clarke-Nelson-Albemarle-Greene-Madison-Rappahannock-Orange-Culpeper-Northern Fauquier-Southern Fauquier-Western Loudoun-Eastern Loudoun-Northern Virginia Blue Ridge-Central Virginia Blue Ridge-Northwest Prince William-Hampshire-Morgan-Berkeley-Jefferson-Hardy-\n321 AM EDT/
  );
});

test('keeps each ZFP forecast period on its own line after unwrapping', () => {
  const product = `.TUESDAY...Partly sunny. Highs in the mid 80s. Northeast winds
around 5 mph.
.TUESDAY NIGHT...Mostly cloudy. Lows in the upper 60s. East winds
around 5 mph in the evening, becoming light and variable.
.WEDNESDAY...Partly sunny with a chance of showers and
thunderstorms. Highs in the mid 80s. Chance of rain 40 percent.
.WEDNESDAY NIGHT...Mostly cloudy. Lows in the lower 70s.
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.equal(
    unwrapped,
    `.TUESDAY...Partly sunny. Highs in the mid 80s. Northeast winds around 5 mph.
.TUESDAY NIGHT...Mostly cloudy. Lows in the upper 60s. East winds around 5 mph in the evening, becoming light and variable.
.WEDNESDAY...Partly sunny with a chance of showers and thunderstorms. Highs in the mid 80s. Chance of rain 40 percent.
.WEDNESDAY NIGHT...Mostly cloudy. Lows in the lower 70s.
`
  );
});

test('preserves RWR section and tabular observation line boundaries', () => {
  const product = `000
ASUS41 KLWX 071910
RWRLWX

REGIONAL WEATHER ROUNDUP
NATIONAL WEATHER SERVICE BALTIMORE MD/WASHINGTON DC
300 PM EDT SUN JUN 07 2026

Note: "FAIR" indicates few or no clouds below 12,000 feet
with no significant weather and/or obstructions to visibility.
 TC=TEMPERATURE CELSIUS

DCZ001-MDZ009-015-VAZ040>042-051-053>054-072000-
WASHINGTON METRO
  
CITY           SKY/WX    TMP DP  RH WIND       PRES   REMARKS
WASHINGTON NAT MOSUNNY   90  59  35 N17G25    29.86F
DULLES         MOSUNNY   89  61  38 NW8G20    29.88F

$$
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.match(
    unwrapped,
    /Note: "FAIR" indicates few or no clouds below 12,000 feet with no significant weather and\/or obstructions to visibility\./
  );
  assert.match(unwrapped, /WASHINGTON METRO\n\nCITY\s+SKY\/WX/);
  assert.match(unwrapped, /WASHINGTON NAT MOSUNNY.+\nDULLES\s+MOSUNNY/);
  assert.doesNotMatch(unwrapped, /WASHINGTON NAT MOSUNNY.+DULLES\s+MOSUNNY/);
});

test('preserves short-duration warning coded lines', () => {
  const product = `WUUS51 KLWX 081900
SVRLWX

VAC107-081945-
/O.NEW.KLWX.SV.W.0001.260608T1900Z-260608T1945Z/
Loudoun VA-

At 300 PM EDT, a severe thunderstorm was located near
Leesburg, moving east at 25 mph.

LAT...LON 3907 7768 3915 7752 3902 7741 3895 7760
TIME...MOT...LOC 1900Z 270DEG 22KT 3904 7759
MAX HAIL SIZE...1.00 IN
MAX WIND GUST...60 MPH

$$
`;

  const unwrapped = unwrapNwsLineWrappedText(product);

  assert.match(unwrapped, /At 300 PM EDT, a severe thunderstorm was located near Leesburg, moving east at 25 mph\./);
  assert.match(unwrapped, /LAT\.\.\.LON 3907 7768.+\nTIME\.\.\.MOT\.\.\.LOC/);
  assert.match(unwrapped, /TIME\.\.\.MOT\.\.\.LOC.+\nMAX HAIL SIZE/);
});
