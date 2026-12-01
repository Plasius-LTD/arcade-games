# ADR 0006: Tokenless initial registration

Status: Accepted for implementation under Task #59 / site Story #2571.
Supersedes ADR 0004's stored-credential route.

The owner requires all public releases through main `cd.yml`, `production` and
Trusted Publishing, without stored npm credentials. Adopt the Schema tokenless
workflow, helper and tests without package-specific publishing logic. Preserve
Arcade's build, test shards, runtime APIs and complete qualification gates.

The existing read-only build job also supports `phase=pack`, producing verified
immutable artifacts without granting production environment/OIDC permissions to
dependency code. Only the ordinary publisher can release through production.

For initial registration only, the owner permits an interactive npm session to
stage the real pipeline archive. npm's generated `0.0.0-stage` marker is not a
usable release. Keep 0.1.0 pending, configure exact trust and prepare unused 0.1.1
through the normal workflow. Never approve/promote the stage locally. After
verified OIDC publication, reject the obsolete stage with owner 2FA.

The [procedure](../design/tokenless-registration.md) binds exact source, run,
attempt and downloaded artifact bytes, verifies the staged copy and private real
version, and records cleanup. Rollback holds publication and never restores a
publishing credential. The inherited `platform.public-artifact-integrity.enabled`
flag cannot disable mandatory integrity checks. No game or site flag changes.
