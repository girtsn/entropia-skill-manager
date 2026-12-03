# Default conversion — v0.2.0-beta.1 (M4)

For s > 0:

```
D_core(s) = (100/sqrt(s) + 425*exp(-s/1250)) * (1 - 0.3*cos(2*pi*s/500))
D_low(s)  = 250*exp(-s/4) + 908 - 1.622*s
r(s)      = 1/max(D_core(s), D_low(s))
F(s)      = integral(0,s,r)
```

r(0)=0. Integrate over fractional endpoints using Gauss–Legendre quadrature, splitting at the two low-curve crossings (~0.006624 and ~297.707306). The prefix cache is generated from the equation, not fitted observations. Supported domain: 0–100656, with the region above 35000 exploratory. Chip-in: F(end)-F(start) = nominal filled implant TT. Extraction: gross = F(start)-F(end), filled = 0.90*gross. Whole-point removals leave at least 1 point, with maximum max(0,floor(start-1)). Continuous target mode is an estimate, not a game instruction. No rate shift, capacity deduction or extra TT quantization.

## Regression benchmark (nominal inputs and displayed integer floors)

| Dataset | Observations | Exact matches |
|---|---:|---:|
| Actual implant chip-in | 52 | 51 |
| Generic 1250 PED chip-in | 14 | 12 |
| Historical ESI preview | 72 | 56 |
| Recent ESI preview | 18 | 9 |

Combined chip-in 63/66; ESI 65/90 including one skill-limited observation. The regression fixtures reproduce known discrepancies rather than silently fitting them away. An ESI preview may differ from the game, including by several points in a low marginal-TT region. The tested fixed and proportional deductions are not universal corrections. Minimum extraction eligibility near 2.04–2.06, extraction rounding and exact TT truncation remain unresolved. No additional minimum TT assumption is enforced. ESI remainder estimates (under 10 PED cash, at least 10 PED reusable implant) remain unchanged. The five original core constants are preserved. M4 is an empirical model, not an official MindArk formula.

