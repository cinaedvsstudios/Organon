# BandLab BPM and playback-speed reference
**Recovered from prior conversation:** 24–25 November 2026 (Berlin; messages around midnight).
**Recorded:** 4 December 2026. Preserve measured observations separately from calculations.

## Formula
For constant-rate audio tempo matching:
speed multiplier = target BPM / original BPM.
predicted resulting BPM = original BPM × speed multiplier.
percentage speed change = (multiplier − 1) × 100.
new duration = original duration / multiplier.

Time signature (e.g. 4/4) does not change this calculation. A separate pitch-preserving stretch mode may be necessary; ordinary playback-rate changes can alter pitch. Project BPM and clip BPM are distinct. Verify actual clip alignment in Studio, not just displayed rounded BPM.

## Previous case: 120 BPM → 127 BPM
Exact multiplier: 127 / 120 = 1.058333333… (increase ~5.8333%).
If BandLab UI allows only two decimal places, use 1.06, predicted 127.20 BPM. The creator actually observed the following values in BandLab (120 BPM source, 4/4):

| Speed | Calculated BPM | Observed displayed BPM |
|---:|---:|---:|
| 1.01 | 121.2 | 121 |
| 1.02 | 122.4 | 123 |
| 1.03 | 123.6 | 124 |
| 1.04 | 124.8 | 125 |
| 1.05 | 126.0 | 126 |
| 1.06 | 127.2 | 127 |
| 1.07 | 128.4 | 129 |

Displayed values do not consistently follow nearest-integer rounding of nominal 120 BPM; tempo detection/internal precision/display rounding may contribute, but the exact cause was not verified. Do not invent a proprietary BandLab formula from these readings. The previous recommendation was 1.06.

## Previous case: 131 BPM → 127 BPM
Exact multiplier: 127 / 131 = 0.9694656489… (decrease ~3.0534%).
Two-decimal setting: 0.97.
Predicted BPM: 131 × 0.97 = 127.07 BPM.
This is a calculated prediction, not a confirmed observed BandLab reading.

## Precision and drift
Prefer exact ratio if supported by an authorized numerical interface. Two-decimal speed controls can make perfect matching impossible. For N beats, timing difference versus target = 60 × N × (1 / actual BPM − 1 / target BPM), in seconds. Check first and last beat, use audible alignment and inspect duration; use exact local pitch-preserving time stretch when UI precision is insufficient, subject to creator approval and automatic import. Retain source file and document changes. Test any new BandLab implementation against these real observations; do not assume UI display equals exact audio tempo.
