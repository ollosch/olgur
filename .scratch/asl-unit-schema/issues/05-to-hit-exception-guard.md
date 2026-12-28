# 05: To Hit exception guard and correctness report

**What to build:** Make the retained To Hit engine exception-aware: use the canonical TH-colour/gyrostabilizer/exception data and structured To Hit engine data to warn or refuse when a relevant unmodeled unit exception applies, keep Kill Matrix consistent, and produce a coverage report targeting >95% of usable-Gun units without unmodeled applicable exceptions.

**Blocked by:** 02 (Sparse features, exceptions, TH colour, and gyrostabilizer), 04 (Structured To Hit table data)

**Status:** ready-for-agent

- [ ] To Hit prefill uses derived TH colour plus per-unit overrides and gyrostabilizer capability; runtime Area/captured/non-qualified/ATR-bearing weapon rules remain enforced.
- [ ] The engine inspects structured unit exceptions/subjects for the active calculation and warns or refuses when a relevant exception is unmodeled, instead of returning a silent result.
- [ ] Kill Matrix uses the same To Hit core and surfaces matching warning/refusal behavior for affected attackers/targets.
- [ ] A local validation report lists usable-Gun units and identifies those with unmodeled applicable exceptions, showing coverage against the >95% target and flagging units needing review.
- [ ] Added/updated tests cover exception warnings/refusal, TH-colour overrides, gyrostabilizer gating, unimplemented-exception behavior, and Kill Matrix consistency; all checks pass.
