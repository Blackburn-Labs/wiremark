# Releasing

The scoped packages **`@wiremark/core`** (`packages/core`, the library) and
**`@wiremark/cli`** (`packages/cli`, the command-line renderer) are published to
npm by the **Publish to npm** workflow (`.github/workflows/release.yml`), which
authenticates via OIDC trusted publishing — no tokens or secrets required. The
workflow publishes core first, then cli (cli depends on core).

To cut a release:

1. Bump `version` in **both** `packages/core/package.json` and
   `packages/cli/package.json` — and the `@wiremark/core` dependency pin in
   `packages/cli/package.json` — to the same new semver (one not already on npm).
2. Run `npm install --package-lock-only --ignore-scripts` to update the root lockfile.
3. Run `RELEASE_TAG=v0.3.0 npm run release:check`, `npm test`, and pack both workspaces to verify the browser bundle and CLI artifacts.
4. Commit and push to `main`.
5. Draft and publish a new **GitHub Release** with a tag matching the version
   (e.g. `v0.3.0`).

Publishing the Release runs the workflow — test suite, then `npm publish
--provenance --access public` for each package — and the new versions (with
provenance attestations) appear on npm a few minutes later. The workflow can also
be run on demand from the **Actions** tab.

The release workflow checks that the tag, both package versions, the CLI's exact
Core dependency, and their lockfile entries agree before building or publishing.
The GitHub Release title/tag does not change the versions in `package.json`.
For a manual run on a branch, package and lockfile consistency is checked; for
a tag run, that tag must also match the package version.

If a release was tagged before its version bump, rerunning the failed job will
still use the old commit. Merge the version fix first, then correct the release
tag to the intended commit before publishing again. Check npm first: a version
that has already been published cannot be reused. Do not move a release tag
that already corresponds to published packages; cut a new version instead.
