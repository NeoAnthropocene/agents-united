# 5. Automated Release and Semantic Versioning with semantic-release

We adopt `semantic-release` triggered on push to the `main` branch via GitHub Actions to automatically manage semantic versioning, changelog generation, git tagging, and npm package publishing to `agents-united`.

Development takes place on the `dev` branch with Pull Requests into `main`.

Authentication & Publishing Architecture:
- `NPM_TOKEN`: npm granular access token with "Bypass two-factor authentication" and Read/Write package permissions, or Trusted Publishing with GitHub Actions OIDC (`id-token: write`).
- `GITHUB_TOKEN`: GitHub workflow permissions (`contents: write`, `issues: write`, `pull-requests: write`).

For npm authentication, see [ADR 0134](0134-publish-with-npm-trusted-publishing.md), which replaces the token above with trusted publishing.

The release no longer writes the version or a changelog to the repository: see [ADR 0151](0151-the-version-lives-in-the-tag-and-on-npm.md).
