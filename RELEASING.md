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

## Downstream rollout checklist

After both Core and CLI versions are available on npm, work through these
consumers. A Core/CLI release does not automatically update bundled engines or
installed skills. Record the version tested and the resulting deployment or
extension release; mark an item as checked without a release when compatibility
is verified and no changes are needed. Consumer version numbers do not have to
match the Core/CLI version.

- [ ] **Published packages:** Install the released Core and CLI in a clean project and smoke-test rendering, navigation flows, and any syntax changed in the release. Confirm the browser bundle is present and CLI uses the intended Core version.
- [ ] **Online editor (`../wiremark-editor`):** Update `@wiremark/core` in `package.json` and the lockfile. Check rendering, diagnostics, autocomplete, the property inspector, and editing/round-tripping of new syntax; adapters may need changes beyond the dependency bump. Run tests and the production build, deploy, and verify the live editor uses the new engine.
- [ ] **IntelliJ (`../wiremark-intellij`):** Update Core in `wiremark-web/package.json` and its lockfile. Test the bundled engine, Markdown preview, and standalone editor against the changed syntax. Bump the plugin version and changelog, build/test the plugin, publish its release, and verify an installed update.
- [ ] **VS Code:** Check the Wiremark Markdown preview extension's current repository and maintainer/release process. Update its Core dependency and lockfile, rebuild, and test a packaged extension with the new syntax. Bump and publish the extension through its maintainer/publisher, then verify an installed update; existing installations do not acquire a new bundled engine from an npm release alone.
- [ ] **Spec-kit (`../wiremark-spec-kit`):** Check compatibility even when no dependency bump is needed. Exercise generation, validation, per-screen rendering, and grouped flow rendering with the released CLI, including multiple navigation targets and shared destination screens. Review any source-scanning logic for syntax changes. Test CLI discovery through the configured command, an installed CLI, and the `npx` fallback; update older global CLI installations. Update commands/docs as needed, and publish a new extension archive if extension files change.
- [ ] **Docs and agent skill (this repository):** Verify the Netlify docs deployment succeeds and the component reference, agent guide, skill files, and downloadable skill ZIP describe the released behavior. The docs build regenerates the references and skill artifacts. Refresh installed skills/plugins through their installation mechanism, and replace uploaded skill ZIPs where applicable.
- [ ] **Marketing site (`../wiremark-www`):** Check examples, screenshots, installation instructions, and integration links for changes needed. It has no Core dependency to bump; redeploy only if its content changes.
