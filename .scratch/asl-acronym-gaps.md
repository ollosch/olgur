# ASL acronym gaps

Generated 2026-12-23 from `backend/data/asl/asl_rules*.json` and `backend/data/asl/asl_index.json`.

Method: collect every `{{A:TERM}}` token in Rule content and check it against the exact `term` values in the Index (case-sensitive). “Occurrences” counts every token occurrence, not distinct rules.

## Summary

- Core rules: **239** distinct tokens; **41** have no exact Index entry; **629** occurrences of those missing tokens.
- Expansion modules (K, O, P, Q, S): **14** additional missing tokens; **197** occurrences.
- No missing token differs from an Index term only by letter case.
- Several tokens look like content typos or malformed tokens rather than missing acronyms (flagged below).

## Core rules missing tokens (41)

| # | Term | Occurrences | Example rule | Note |
|---|---|---:|---|---|
| 1 | `AA` | 126 | B.11.3.2 | |
| 2 | `PF` | 84 | A.4.5.1 — Counter Exhaustion (CX) | |
| 3 | `AT` | 69 | A.5.1.3.2 — Vehicular | |
| 4 | `HW` | 59 | A.19.3.1 — Movement | |
| 5 | `KEU` | 38 | A.10.9 — Comprehensive Rout Example | |
| 6 | `ID` | 36 | A.2.2 — Grid Coordinates | |
| 7 | `T-H` | 36 | G.1.4.2.1 — Tank Hunter (T-H) Heroes | |
| 8 | `OP` | 32 | A.25.5.7 — DYO | |
| 9 | `A-P` | 28 | A.12.1.4 — Removal | |
| 10 | `APCR` | 27 | A.8.2 — Residual Firepower | |
| 11 | `APDS` | 16 | A.8.2 — Residual Firepower | |
| 12 | `PFk` | 15 | A.8.2.5 — Ordnance | |
| 13 | `INF` | 10 | A.4.4.1 — AFPh SW Fire Limits | |
| 14 | `DD` | 5 | D.16.1 | |
| 15 | `ETO` | 5 | H.6 — U.S. Vehicle Notes | |
| 16 | `HASL` | 5 | B.99.6 — Village Terrain | |
| 17 | `NCA` | 5 | B.30.1.1.3 — NCA Defense Modification | |
| 18 | `PSW` | 4 | C.2.2.4.0.1 — Gun Duels | |
| 19 | `CR` | 3 | C.11.6 — Gun Destruction Table | |
| 20 | `CS` | 2 | D.5.6 — Crew Survival (CS) | |
| 21 | `G.M.D` | 2 | H.1.2.8 — ELR Generation | |
| 22 | `G.M.D,` | 2 | H.1.5.3.1 — Air Support | suspected typo: trailing comma |
| 23 | `PlAT` | 2 | B.11.3.1 | suspected typo: `PIAT`? |
| 24 | `1KIA` | 1 | B.28.5.2 | |
| 25 | `ATM` | 1 | A.25.3.2 — Ordnance | |
| 26 | `B.0.10` | 1 | G.11.8.5 — SMOKE | looks like a rule reference, not an acronym |
| 27 | `B.9.5.2` | 1 | B.9.5.2.1 — Hexside {{A:LOS}} | looks like a rule reference, not an acronym |
| 28 | `C.7.2.2` | 1 | E.7.4.1 — MG Armament | looks like a rule reference, not an acronym |
| 29 | `CTT` | 1 | A.11.1.1 — Resolution | |
| 30 | `D.7.2` | 1 | C.2.2.4.0.1 — Gun Duels | looks like a rule reference, not an acronym |
| 31 | `DYP` | 1 | E.1.2.3 — Recon | |
| 32 | `EIRR` | 1 | D.15.4.6 — Wreck Check | |
| 33 | `FEE` | 1 | A.12.1.5 — Detection | |
| 34 | `FMMO` | 1 | A.9.2.2.1 — Alternate Hex Grain | |
| 35 | `IFT ` | 1 | D.0.8.2 — General | suspected typo: trailing space |
| 36 | `KIA#` | 1 | A.7.3.0.8 — vs Unarmored Vehicles | |
| 37 | `lFE` | 1 | G.5.6 — Fire | suspected typo: lowercase `l` |
| 38 | `TEM), and is therefore out of the 4-4-7’s {{A:LOS` | 1 | B.9.5.5 — Concealment | malformed token |
| 39 | `Tl` | 1 | C.10.2.3 — Quick Set-Up (QSU) | suspected typo |
| 40 | `US` | 1 | C.1.2 — Radio Contact Attempt | |
| 41 | `WA ({{L:B.9.3.2.3` | 1 | B.9.5.5 — Concealment | malformed token |

## Expansion modules: additional missing tokens (14)

| Term | Occurrences | Example rule |
|---|---:|---|
| `SASL` | 61 | S.0 — Generalities |
| `CMD` | 47 | S.0.0 — Solitaire ASL Terms & Definitions |
| `MSR` | 25 | S.0.0 — Solitaire ASL Terms & Definitions |
| `EBE` | 22 | S.0.0 — Solitaire ASL Terms & Definitions |
| `AC#` | 9 | S.0.0 — Solitaire ASL Terms & Definitions |
| `CMD#` | 7 | S.16.2 — CMD# |
| `IP` | 7 | S.0.0 — Solitaire ASL Terms & Definitions |
| `RAS` | 6 | S.0.0 — Solitaire ASL Terms & Definitions |
| `REH` | 6 | S.0.0 — Solitaire ASL Terms & Definitions |
| `RCT` | 3 | S.8.7.2 — Type & Resolution |
| `11.4` | 1 | K.4 — Day 4 - Close Combat |
| `BH` | 1 | S.17.8.2.1 — MMC Replacement Class/Type |
| `RVCA` | 1 | S.5.7.1.2 — In Bog Terrain |
| `STC` | 1 | S.8.9.2 — Friendly DFPh Attack |
