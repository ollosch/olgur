# Bugs to tackle later

These are deferred from the frontend simplification; any release or security impact must be evaluated separately.

- SOP/ASOP viewer fidelity and filtering issues: see [system-content issue 04](system-content-architecture/issues/04-shared-sop-viewer.md).
- Raw HTML tables in Rule content are escaped by the current renderer rather than displayed as tables.
- The existing persistent Released-content cache can miss a Back-edit when the version stays the same but its revision changes.
- The existing proofreading authorization mismatch remains tracked in [issue 13](system-content-architecture/issues/13-proofreading-authorization.md).
