# 04: One saved-source read

**What to build:** Reading a saved content source and comparing a released Rule with its draft use one precedence, so a back-edit can never disagree with the reader about what the saved copy says.

**Why:** The source-aware loader was extracted, then the comparison path copied its cached-to-network order, version matching, and line-break normalization instead of calling it.

**Blocked by:** 03: One source truth.

**Status:** needs-triage

- [ ] One read returns saved or network items, or a typed failure, for a given source and content kind.
- [ ] The loader and the Rule comparison both call that read.
- [ ] Version matching and line-break normalization are written once.
- [ ] Draft content kinds and Draft URL construction are declared once.
- [ ] Per-kind adapters still own their URLs, normalizers, and target maps.
- [ ] Comparison tests assert comparison outcomes; the read ladder is pinned once.
- [ ] No change to what the reader displays.
