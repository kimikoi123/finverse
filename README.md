# Finverse

## Release history

Open **Settings → What's new** to see the version running on this device and read the [changelog](CHANGELOG.md). The app bundles these notes for offline use. Entries before v1.0.0 use their pull request numbers.

### Preparing a release

1. Run `npm version patch --no-git-tag-version` for fixes. Use `minor` for new features or `major` for breaking changes.
2. Add an entry at the top of `CHANGELOG.md` with the heading `## vX.Y.Z - YYYY-MM-DD`, a one-line title and plain-text bullet points. The app reads these entries directly.
3. Run `npm test` and `npm run build`. The release history tests check that the latest notes match the package version.
4. After merging, tag the merge commit with the same version using `git tag -a vX.Y.Z <merge-sha> -m "Finverse vX.Y.Z"` and push that tag with `git push origin vX.Y.Z`.

## React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
