# Third-Party Notices

> Auto-generated on **2026-06-02**. Do not edit manually.
> Regenerate before each production release (see [docs/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md](docs/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md)).

## How to regenerate

```bash
# From repository root (npm lockfile only; no network required for admin):
node scripts/compliance/generate-third-party-notices.mjs

# Or from admin workspace (after npm ci):
cd admin && npm run licenses:report

# For accurate Python licenses, install backend deps first:
pip install -r backend/requirements.txt
pip install pip-licenses
node scripts/compliance/generate-third-party-notices.mjs
```

## Summary

| Stack | Packages | Source |
|-------|----------|--------|
| Admin (npm) | 793 | `admin/package-lock.json` |
| Backend (pip, direct) | 29 | `backend/requirements.txt` |

> Transitive Python dependencies are included when `pip-licenses` is installed; otherwise only direct requirements are listed with fallback SPDX names.

## Admin Dashboard (npm)

### MIT

- `@adobe/css-tools@4.4.4` — MIT
- `@asamuzakjp/css-color@5.1.11` — MIT
- `@asamuzakjp/dom-selector@7.1.1` — MIT
- `@asamuzakjp/generational-cache@1.0.1` — MIT
- `@asamuzakjp/nwsapi@2.3.9` — MIT
- `@babel/code-frame@7.29.0` — MIT
- `@babel/compat-data@7.29.0` — MIT
- `@babel/core@7.29.0` — MIT
- `@babel/generator@7.29.1` — MIT
- `@babel/helper-compilation-targets@7.28.6` — MIT
- `@babel/helper-globals@7.28.0` — MIT
- `@babel/helper-module-imports@7.28.6` — MIT
- `@babel/helper-module-transforms@7.28.6` — MIT
- `@babel/helper-plugin-utils@7.28.6` — MIT
- `@babel/helper-string-parser@7.27.1` — MIT
- `@babel/helper-validator-identifier@7.28.5` — MIT
- `@babel/helper-validator-option@7.27.1` — MIT
- `@babel/helpers@7.29.2` — MIT
- `@babel/parser@7.29.2` — MIT
- `@babel/plugin-transform-react-jsx-self@7.27.1` — MIT
- `@babel/plugin-transform-react-jsx-source@7.27.1` — MIT
- `@babel/runtime@7.29.2` — MIT
- `@babel/template@7.28.6` — MIT
- `@babel/traverse@7.29.0` — MIT
- `@babel/types@7.29.0` — MIT
- `@bramus/specificity@2.4.2` — MIT
- `@csstools/color-helpers@6.0.2` — MIT-0
- `@csstools/css-calc@3.2.0` — MIT
- `@csstools/css-color-parser@4.1.0` — MIT
- `@csstools/css-parser-algorithms@4.0.0` — MIT
- `@csstools/css-syntax-patches-for-csstree@1.1.3` — MIT-0
- `@csstools/css-tokenizer@4.0.0` — MIT
- `@develar/schema-utils@2.6.5` — MIT
- `@electron/asar@3.4.1` — MIT
- `@electron/fuses@1.8.0` — MIT
- `@electron/get@2.0.3` — MIT
- `@electron/get@3.1.0` — MIT
- `@electron/notarize@2.5.0` — MIT
- `@electron/rebuild@4.0.4` — MIT
- `@electron/universal@2.0.3` — MIT
- `@emnapi/core@1.10.0` — MIT
- `@emnapi/runtime@1.10.0` — MIT
- `@emnapi/wasi-threads@1.2.1` — MIT
- `@esbuild/aix-ppc64@0.25.12` — MIT
- `@esbuild/aix-ppc64@0.28.0` — MIT
- `@esbuild/android-arm@0.25.12` — MIT
- `@esbuild/android-arm@0.28.0` — MIT
- `@esbuild/android-arm64@0.25.12` — MIT
- `@esbuild/android-arm64@0.28.0` — MIT
- `@esbuild/android-x64@0.25.12` — MIT
- `@esbuild/android-x64@0.28.0` — MIT
- `@esbuild/darwin-arm64@0.25.12` — MIT
- `@esbuild/darwin-arm64@0.28.0` — MIT
- `@esbuild/darwin-x64@0.25.12` — MIT
- `@esbuild/darwin-x64@0.28.0` — MIT
- `@esbuild/freebsd-arm64@0.25.12` — MIT
- `@esbuild/freebsd-arm64@0.28.0` — MIT
- `@esbuild/freebsd-x64@0.25.12` — MIT
- `@esbuild/freebsd-x64@0.28.0` — MIT
- `@esbuild/linux-arm@0.25.12` — MIT
- `@esbuild/linux-arm@0.28.0` — MIT
- `@esbuild/linux-arm64@0.25.12` — MIT
- `@esbuild/linux-arm64@0.28.0` — MIT
- `@esbuild/linux-ia32@0.25.12` — MIT
- `@esbuild/linux-ia32@0.28.0` — MIT
- `@esbuild/linux-loong64@0.25.12` — MIT
- `@esbuild/linux-loong64@0.28.0` — MIT
- `@esbuild/linux-mips64el@0.25.12` — MIT
- `@esbuild/linux-mips64el@0.28.0` — MIT
- `@esbuild/linux-ppc64@0.25.12` — MIT
- `@esbuild/linux-ppc64@0.28.0` — MIT
- `@esbuild/linux-riscv64@0.25.12` — MIT
- `@esbuild/linux-riscv64@0.28.0` — MIT
- `@esbuild/linux-s390x@0.25.12` — MIT
- `@esbuild/linux-s390x@0.28.0` — MIT
- `@esbuild/linux-x64@0.25.12` — MIT
- `@esbuild/linux-x64@0.28.0` — MIT
- `@esbuild/netbsd-arm64@0.25.12` — MIT
- `@esbuild/netbsd-arm64@0.28.0` — MIT
- `@esbuild/netbsd-x64@0.25.12` — MIT
- `@esbuild/netbsd-x64@0.28.0` — MIT
- `@esbuild/openbsd-arm64@0.25.12` — MIT
- `@esbuild/openbsd-arm64@0.28.0` — MIT
- `@esbuild/openbsd-x64@0.25.12` — MIT
- `@esbuild/openbsd-x64@0.28.0` — MIT
- `@esbuild/openharmony-arm64@0.25.12` — MIT
- `@esbuild/openharmony-arm64@0.28.0` — MIT
- `@esbuild/sunos-x64@0.25.12` — MIT
- `@esbuild/sunos-x64@0.28.0` — MIT
- `@esbuild/win32-arm64@0.25.12` — MIT
- `@esbuild/win32-arm64@0.28.0` — MIT
- `@esbuild/win32-ia32@0.25.12` — MIT
- `@esbuild/win32-ia32@0.28.0` — MIT
- `@esbuild/win32-x64@0.25.12` — MIT
- `@esbuild/win32-x64@0.28.0` — MIT
- `@eslint-community/eslint-utils@4.9.1` — MIT
- `@eslint-community/regexpp@4.12.2` — MIT
- `@eslint/js@10.0.1` — MIT
- `@exodus/bytes@1.15.0` — MIT
- `@floating-ui/core@1.7.5` — MIT
- `@floating-ui/dom@1.7.6` — MIT
- `@floating-ui/react@0.27.19` — MIT
- `@floating-ui/react-dom@2.1.8` — MIT
- `@floating-ui/utils@0.2.11` — MIT
- `@jridgewell/gen-mapping@0.3.13` — MIT
- `@jridgewell/remapping@2.3.5` — MIT
- `@jridgewell/resolve-uri@3.1.2` — MIT
- `@jridgewell/sourcemap-codec@1.5.5` — MIT
- `@jridgewell/trace-mapping@0.3.31` — MIT
- `@malept/flatpak-bundler@0.4.0` — MIT
- `@mantine/core@9.1.0` — MIT
- `@mantine/form@9.1.0` — MIT
- `@mantine/hooks@9.1.0` — MIT
- `@mantine/notifications@9.1.0` — MIT
- `@mantine/store@9.1.0` — MIT
- `@mapbox/jsonlint-lines-primitives@2.0.2` — MIT
- `@maplibre/mlt@1.1.9` — (MIT OR Apache-2.0)
- `@maplibre/vt-pbf@4.3.0` — MIT
- `@napi-rs/wasm-runtime@1.1.4` — MIT
- `@oxc-project/types@0.127.0` — MIT
- `@radix-ui/primitive@1.1.3` — MIT
- `@radix-ui/react-compose-refs@1.1.2` — MIT
- `@radix-ui/react-context@1.1.2` — MIT
- `@radix-ui/react-dialog@1.1.15` — MIT
- `@radix-ui/react-dismissable-layer@1.1.11` — MIT
- `@radix-ui/react-focus-guards@1.1.3` — MIT
- `@radix-ui/react-focus-scope@1.1.7` — MIT
- `@radix-ui/react-id@1.1.1` — MIT
- `@radix-ui/react-portal@1.1.9` — MIT
- `@radix-ui/react-presence@1.1.5` — MIT
- `@radix-ui/react-primitive@2.1.3` — MIT
- `@radix-ui/react-primitive@2.1.3` — MIT
- `@radix-ui/react-primitive@2.1.3` — MIT
- `@radix-ui/react-primitive@2.1.3` — MIT
- `@radix-ui/react-primitive@2.1.4` — MIT
- `@radix-ui/react-slot@1.2.3` — MIT
- `@radix-ui/react-slot@1.2.4` — MIT
- `@radix-ui/react-use-callback-ref@1.1.1` — MIT
- `@radix-ui/react-use-controllable-state@1.2.2` — MIT
- `@radix-ui/react-use-effect-event@0.0.2` — MIT
- `@radix-ui/react-use-escape-keydown@1.1.1` — MIT
- `@radix-ui/react-use-layout-effect@1.1.1` — MIT
- `@reduxjs/toolkit@2.12.0` — MIT
- `@rolldown/binding-android-arm64@1.0.0-rc.17` — MIT
- `@rolldown/binding-darwin-arm64@1.0.0-rc.17` — MIT
- `@rolldown/binding-darwin-x64@1.0.0-rc.17` — MIT
- `@rolldown/binding-freebsd-x64@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-arm-gnueabihf@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-arm64-gnu@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-arm64-musl@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-ppc64-gnu@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-s390x-gnu@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-x64-gnu@1.0.0-rc.17` — MIT
- `@rolldown/binding-linux-x64-musl@1.0.0-rc.17` — MIT
- `@rolldown/binding-openharmony-arm64@1.0.0-rc.17` — MIT
- `@rolldown/binding-wasm32-wasi@1.0.0-rc.17` — MIT
- `@rolldown/binding-win32-arm64-msvc@1.0.0-rc.17` — MIT
- `@rolldown/binding-win32-x64-msvc@1.0.0-rc.17` — MIT
- `@rolldown/pluginutils@1.0.0-beta.27` — MIT
- `@rolldown/pluginutils@1.0.0-rc.17` — MIT
- `@rollup/rollup-android-arm-eabi@4.60.2` — MIT
- `@rollup/rollup-android-arm64@4.60.2` — MIT
- `@rollup/rollup-darwin-arm64@4.60.2` — MIT
- `@rollup/rollup-darwin-x64@4.60.2` — MIT
- `@rollup/rollup-freebsd-arm64@4.60.2` — MIT
- `@rollup/rollup-freebsd-x64@4.60.2` — MIT
- `@rollup/rollup-linux-arm-gnueabihf@4.60.2` — MIT
- `@rollup/rollup-linux-arm-musleabihf@4.60.2` — MIT
- `@rollup/rollup-linux-arm64-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-arm64-musl@4.60.2` — MIT
- `@rollup/rollup-linux-loong64-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-loong64-musl@4.60.2` — MIT
- `@rollup/rollup-linux-ppc64-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-ppc64-musl@4.60.2` — MIT
- `@rollup/rollup-linux-riscv64-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-riscv64-musl@4.60.2` — MIT
- `@rollup/rollup-linux-s390x-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-x64-gnu@4.60.2` — MIT
- `@rollup/rollup-linux-x64-musl@4.60.2` — MIT
- `@rollup/rollup-openbsd-x64@4.60.2` — MIT
- `@rollup/rollup-openharmony-arm64@4.60.2` — MIT
- `@rollup/rollup-win32-arm64-msvc@4.60.2` — MIT
- `@rollup/rollup-win32-ia32-msvc@4.60.2` — MIT
- `@rollup/rollup-win32-x64-gnu@4.60.2` — MIT
- `@rollup/rollup-win32-x64-msvc@4.60.2` — MIT
- `@sindresorhus/is@4.6.0` — MIT
- `@standard-schema/spec@1.1.0` — MIT
- `@standard-schema/utils@0.3.0` — MIT
- `@szmarczak/http-timer@4.0.6` — MIT
- `@tabler/icons@3.44.0` — MIT
- `@tabler/icons-react@3.44.0` — MIT
- `@tanstack/query-core@5.100.5` — MIT
- `@tanstack/react-query@5.100.5` — MIT
- `@testing-library/dom@10.4.1` — MIT
- `@testing-library/jest-dom@6.9.1` — MIT
- `@testing-library/react@16.3.2` — MIT
- `@tybys/wasm-util@0.10.1` — MIT
- `@types/aria-query@5.0.4` — MIT
- `@types/babel__core@7.20.5` — MIT
- `@types/babel__generator@7.27.0` — MIT
- `@types/babel__template@7.4.4` — MIT
- `@types/babel__traverse@7.28.0` — MIT
- `@types/cacheable-request@6.0.3` — MIT
- `@types/chai@5.2.3` — MIT
- `@types/d3-array@3.2.2` — MIT
- `@types/d3-color@3.1.3` — MIT
- `@types/d3-ease@3.0.2` — MIT
- `@types/d3-interpolate@3.0.4` — MIT
- `@types/d3-path@3.1.1` — MIT
- `@types/d3-scale@4.0.9` — MIT
- `@types/d3-shape@3.1.8` — MIT
- `@types/d3-time@3.0.4` — MIT
- `@types/d3-timer@3.0.2` — MIT
- `@types/debug@4.1.13` — MIT
- `@types/deep-eql@4.0.2` — MIT
- `@types/esrecurse@4.3.1` — MIT
- `@types/estree@1.0.8` — MIT
- `@types/fs-extra@9.0.13` — MIT
- `@types/geojson@7946.0.16` — MIT
- `@types/http-cache-semantics@4.2.0` — MIT
- `@types/json-schema@7.0.15` — MIT
- `@types/keyv@3.1.4` — MIT
- `@types/ms@2.1.0` — MIT
- `@types/node@24.12.2` — MIT
- `@types/node@25.6.0` — MIT
- `@types/plist@3.0.5` — MIT
- `@types/react@19.2.14` — MIT
- `@types/react-dom@19.2.3` — MIT
- `@types/responselike@1.0.3` — MIT
- `@types/supercluster@7.1.3` — MIT
- `@types/use-sync-external-store@0.0.6` — MIT
- `@types/verror@1.10.11` — MIT
- `@types/yauzl@2.10.3` — MIT
- `@typescript-eslint/eslint-plugin@8.59.0` — MIT
- `@typescript-eslint/parser@8.59.0` — MIT
- `@typescript-eslint/project-service@8.59.0` — MIT
- `@typescript-eslint/scope-manager@8.59.0` — MIT
- `@typescript-eslint/tsconfig-utils@8.59.0` — MIT
- `@typescript-eslint/type-utils@8.59.0` — MIT
- `@typescript-eslint/types@8.59.0` — MIT
- `@typescript-eslint/typescript-estree@8.59.0` — MIT
- `@typescript-eslint/utils@8.59.0` — MIT
- `@typescript-eslint/visitor-keys@8.59.0` — MIT
- `@vitejs/plugin-react@4.7.0` — MIT
- `@vitest/expect@4.1.5` — MIT
- `@vitest/mocker@4.1.5` — MIT
- `@vitest/pretty-format@4.1.5` — MIT
- `@vitest/runner@4.1.5` — MIT
- `@vitest/snapshot@4.1.5` — MIT
- `@vitest/spy@4.1.5` — MIT
- `@vitest/utils@4.1.5` — MIT
- `@xmldom/xmldom@0.8.13` — MIT
- `7zip-bin@5.2.0` — MIT
- `acorn@8.16.0` — MIT
- `acorn-jsx@5.3.2` — MIT
- `agent-base@6.0.2` — MIT
- `agent-base@7.1.4` — MIT
- `ajv@6.15.0` — MIT
- `ajv-keywords@3.5.2` — MIT
- `ansi-regex@5.0.1` — MIT
- `ansi-styles@4.3.0` — MIT
- `ansi-styles@4.3.0` — MIT
- `ansi-styles@4.3.0` — MIT
- `ansi-styles@5.2.0` — MIT
- `app-builder-bin@5.0.0-alpha.12` — MIT
- `app-builder-lib@26.8.1` — MIT
- `aria-hidden@1.2.6` — MIT
- `assert-plus@1.0.0` — MIT
- `assertion-error@2.0.1` — MIT
- `astral-regex@2.0.0` — MIT
- `async@3.2.6` — MIT
- `async-exit-hook@2.0.1` — MIT
- `asynckit@0.4.0` — MIT
- `axios@1.16.1` — MIT
- `balanced-match@1.0.2` — MIT
- `balanced-match@1.0.2` — MIT
- `balanced-match@1.0.2` — MIT
- `balanced-match@1.0.2` — MIT
- `balanced-match@1.0.2` — MIT
- `balanced-match@4.0.4` — MIT
- `base64-js@1.5.1` — MIT
- `bidi-js@1.0.3` — MIT
- `boolean@3.2.0` — MIT
- `brace-expansion@1.1.14` — MIT
- `brace-expansion@1.1.14` — MIT
- `brace-expansion@1.1.14` — MIT
- `brace-expansion@2.1.0` — MIT
- `brace-expansion@2.1.0` — MIT
- `brace-expansion@5.0.5` — MIT
- `browserslist@4.28.2` — MIT
- `buffer@5.7.1` — MIT
- `buffer-crc32@0.2.13` — MIT
- `buffer-from@1.1.2` — MIT
- `builder-util@26.8.1` — MIT
- `builder-util-runtime@9.5.1` — MIT
- `cacheable-lookup@5.0.4` — MIT
- `cacheable-request@7.0.4` — MIT
- `call-bind-apply-helpers@1.0.2` — MIT
- `chai@6.2.2` — MIT
- `chalk@4.1.2` — MIT
- `chromium-pickle-js@0.2.0` — MIT
- `ci-info@4.3.1` — MIT
- `ci-info@4.4.0` — MIT
- `cli-truncate@2.1.0` — MIT
- `clone-response@1.0.3` — MIT
- `clsx@2.1.1` — MIT
- `cmdk@1.1.1` — MIT
- `color-convert@2.0.1` — MIT
- `color-name@1.1.4` — MIT
- `combined-stream@1.0.8` — MIT
- `commander@5.1.0` — MIT
- `commander@9.5.0` — MIT
- `compare-version@0.1.2` — MIT
- `concat-map@0.0.1` — MIT
- `concurrently@9.2.1` — MIT
- `convert-source-map@2.0.0` — MIT
- `cookie@1.1.1` — MIT
- `core-util-is@1.0.2` — MIT
- `crc@3.8.0` — MIT
- `cross-dirname@0.1.0` — MIT
- `cross-env@7.0.3` — MIT
- `cross-spawn@7.0.6` — MIT
- `css-tree@3.2.1` — MIT
- `css.escape@1.5.1` — MIT
- `csstype@3.2.3` — MIT
- `data-urls@7.0.0` — MIT
- `date-fns@4.1.0` — MIT
- `debug@4.4.3` — MIT
- `decimal.js@10.6.0` — MIT
- `decimal.js-light@2.5.1` — MIT
- `decompress-response@6.0.0` — MIT
- `deep-is@0.1.4` — MIT
- `defer-to-connect@2.0.1` — MIT
- `define-data-property@1.1.4` — MIT
- `define-properties@1.2.1` — MIT
- `delayed-stream@1.0.0` — MIT
- `dequal@2.0.3` — MIT
- `detect-node@2.1.0` — MIT
- `detect-node-es@1.1.0` — MIT
- `dir-compare@4.2.0` — MIT
- `dmg-builder@26.8.1` — MIT
- `dmg-license@1.0.11` — MIT
- `dom-accessibility-api@0.5.16` — MIT
- `dom-accessibility-api@0.6.3` — MIT
- `dom-helpers@5.2.1` — MIT
- `dunder-proto@1.0.1` — MIT
- `electron@41.3.0` — MIT
- `electron-builder@26.8.1` — MIT
- `electron-builder-squirrel-windows@26.8.1` — MIT
- `electron-publish@26.8.1` — MIT
- `electron-winstaller@5.4.0` — MIT
- `emoji-regex@8.0.0` — MIT
- `end-of-stream@1.4.5` — MIT
- `env-paths@2.2.1` — MIT
- `err-code@2.0.3` — MIT
- `es-define-property@1.0.1` — MIT
- `es-errors@1.3.0` — MIT
- `es-module-lexer@2.0.0` — MIT
- `es-object-atoms@1.1.1` — MIT
- `es-set-tostringtag@2.1.0` — MIT
- `es-toolkit@1.46.1` — MIT
- `es6-error@4.1.1` — MIT
- `esbuild@0.25.12` — MIT
- `esbuild@0.28.0` — MIT
- `escalade@3.2.0` — MIT
- `escape-string-regexp@4.0.0` — MIT
- `eslint@10.2.1` — MIT
- `eslint-plugin-react-hooks@7.1.1` — MIT
- `eslint-plugin-react-refresh@0.5.2` — MIT
- `estree-walker@3.0.3` — MIT
- `eventemitter3@5.0.4` — MIT
- `extsprintf@1.4.1` — MIT
- `fast-deep-equal@3.1.3` — MIT
- `fast-json-stable-stringify@2.1.0` — MIT
- `fast-levenshtein@2.0.6` — MIT
- `fd-slicer@1.1.0` — MIT
- `fdir@6.5.0` — MIT
- `file-entry-cache@8.0.0` — MIT
- `find-up@5.0.0` — MIT
- `flat-cache@4.0.1` — MIT
- `follow-redirects@1.16.0` — MIT
- `form-data@4.0.5` — MIT
- `framer-motion@12.38.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@10.1.0` — MIT
- `fs-extra@11.3.4` — MIT
- `fs-extra@11.3.5` — MIT
- `fs-extra@7.0.1` — MIT
- `fs-extra@8.1.0` — MIT
- `fs-extra@8.1.0` — MIT
- `fs-extra@9.1.0` — MIT
- `fs-extra@9.1.0` — MIT
- `fs-extra@9.1.0` — MIT
- `fsevents@2.3.3` — MIT
- `function-bind@1.1.2` — MIT
- `gensync@1.0.0-beta.2` — MIT
- `get-intrinsic@1.3.0` — MIT
- `get-nonce@1.0.1` — MIT
- `get-proto@1.0.1` — MIT
- `get-stream@5.2.0` — MIT
- `gl-matrix@3.4.4` — MIT
- `globals@17.5.0` — MIT
- `globalthis@1.0.4` — MIT
- `gopd@1.2.0` — MIT
- `got@11.8.6` — MIT
- `has-flag@4.0.0` — MIT
- `has-property-descriptors@1.0.2` — MIT
- `has-symbols@1.1.0` — MIT
- `has-tostringtag@1.0.2` — MIT
- `hasown@2.0.3` — MIT
- `hermes-estree@0.25.1` — MIT
- `hermes-parser@0.25.1` — MIT
- `html-encoding-sniffer@6.0.0` — MIT
- `http-proxy-agent@7.0.2` — MIT
- `http2-wrapper@1.0.3` — MIT
- `https-proxy-agent@5.0.1` — MIT
- `https-proxy-agent@7.0.6` — MIT
- `iconv-corefoundation@1.1.7` — MIT
- `iconv-lite@0.6.3` — MIT
- `ignore@5.3.2` — MIT
- `ignore@7.0.5` — MIT
- `immer@10.2.0` — MIT
- `immer@11.1.8` — MIT
- `imurmurhash@0.1.4` — MIT
- `indent-string@4.0.0` — MIT
- `is-extglob@2.1.1` — MIT
- `is-fullwidth-code-point@3.0.0` — MIT
- `is-glob@4.0.3` — MIT
- `is-potential-custom-element-name@1.0.1` — MIT
- `isbinaryfile@4.0.10` — MIT
- `isbinaryfile@5.0.7` — MIT
- `jiti@2.6.1` — MIT
- `js-tokens@4.0.0` — MIT
- `js-yaml@4.1.1` — MIT
- `jsdom@29.0.2` — MIT
- `jsesc@3.1.0` — MIT
- `json-buffer@3.0.1` — MIT
- `json-schema-traverse@0.4.1` — MIT
- `json-stable-stringify-without-jsonify@1.0.1` — MIT
- `json-stringify-pretty-compact@4.0.0` — MIT
- `json5@2.2.3` — MIT
- `jsonfile@4.0.0` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `jsonfile@6.2.1` — MIT
- `keyv@4.5.4` — MIT
- `klona@2.0.6` — MIT
- `lazy-val@1.0.5` — MIT
- `levn@0.4.1` — MIT
- `locate-path@6.0.0` — MIT
- `lodash@4.18.1` — MIT
- `loose-envify@1.4.0` — MIT
- `lowercase-keys@2.0.0` — MIT
- `lz-string@1.5.0` — MIT
- `magic-string@0.30.21` — MIT
- `matcher@3.0.0` — MIT
- `math-intrinsics@1.1.0` — MIT
- `mime@2.6.0` — MIT
- `mime-db@1.52.0` — MIT
- `mime-types@2.1.35` — MIT
- `mimic-response@1.0.1` — MIT
- `mimic-response@3.1.0` — MIT
- `min-indent@1.0.1` — MIT
- `minimist@1.2.8` — MIT
- `minizlib@3.1.0` — MIT
- `mkdirp@0.5.6` — MIT
- `motion-dom@12.38.0` — MIT
- `motion-utils@12.36.0` — MIT
- `ms@2.1.3` — MIT
- `murmurhash-js@1.0.0` — MIT
- `nanoid@3.3.11` — MIT
- `natural-compare@1.4.0` — MIT
- `node-abi@4.28.0` — MIT
- `node-addon-api@1.7.2` — MIT
- `node-api-version@0.2.1` — MIT
- `node-gyp@12.3.0` — MIT
- `node-releases@2.0.38` — MIT
- `normalize-url@6.1.0` — MIT
- `object-assign@4.1.1` — MIT
- `object-keys@1.1.1` — MIT
- `obug@2.1.1` — MIT
- `optionator@0.9.4` — MIT
- `p-cancelable@2.1.1` — MIT
- `p-limit@3.1.0` — MIT
- `p-locate@5.0.0` — MIT
- `parse5@8.0.1` — MIT
- `path-exists@4.0.0` — MIT
- `path-is-absolute@1.0.1` — MIT
- `path-key@3.1.1` — MIT
- `pathe@2.0.3` — MIT
- `pe-library@0.4.1` — MIT
- `pend@1.2.0` — MIT
- `picomatch@4.0.4` — MIT
- `plist@3.1.0` — MIT
- `postcss@8.5.10` — MIT
- `postject@1.0.0-alpha.6` — MIT
- `prelude-ls@1.2.1` — MIT
- `pretty-format@27.5.1` — MIT
- `progress@2.0.3` — MIT
- `promise-retry@2.0.1` — MIT
- `prop-types@15.8.1` — MIT
- `proper-lockfile@4.1.2` — MIT
- `protocol-buffers-schema@3.6.1` — MIT
- `proxy-from-env@2.1.0` — MIT
- `pump@3.0.4` — MIT
- `punycode@2.3.1` — MIT
- `quick-lru@5.1.1` — MIT
- `react@19.2.5` — MIT
- `react-dom@19.2.5` — MIT
- `react-is@16.13.1` — MIT
- `react-is@17.0.2` — MIT
- `react-number-format@5.4.5` — MIT
- `react-redux@9.3.0` — MIT
- `react-refresh@0.17.0` — MIT
- `react-remove-scroll@2.7.2` — MIT
- `react-remove-scroll-bar@2.3.8` — MIT
- `react-router@7.14.2` — MIT
- `react-router-dom@7.14.2` — MIT
- `react-style-singleton@2.2.3` — MIT
- `read-binary-file-arch@1.0.6` — MIT
- `recharts@3.8.1` — MIT
- `redent@3.0.0` — MIT
- `redux@5.0.1` — MIT
- `redux-thunk@3.1.0` — MIT
- `require-directory@2.1.1` — MIT
- `require-from-string@2.0.2` — MIT
- `resedit@1.7.2` — MIT
- `reselect@5.1.1` — MIT
- `resolve-alpn@1.2.1` — MIT
- `resolve-protobuf-schema@2.1.0` — MIT
- `responselike@2.0.1` — MIT
- `retry@0.12.0` — MIT
- `rolldown@1.0.0-rc.17` — MIT
- `rollup@4.60.2` — MIT
- `safer-buffer@2.1.2` — MIT
- `scheduler@0.27.0` — MIT
- `semver-compare@1.0.0` — MIT
- `serialize-error@7.0.1` — MIT
- `set-cookie-parser@2.7.2` — MIT
- `shebang-command@2.0.0` — MIT
- `shebang-regex@3.0.0` — MIT
- `shell-quote@1.8.3` — MIT
- `simple-update-notifier@2.0.0` — MIT
- `slice-ansi@3.0.0` — MIT
- `smart-buffer@4.2.0` — MIT
- `source-map-support@0.5.21` — MIT
- `stackback@0.0.2` — MIT
- `stat-mode@1.0.0` — MIT
- `std-env@4.1.0` — MIT
- `string-width@4.2.3` — MIT
- `strip-ansi@6.0.1` — MIT
- `strip-indent@3.0.0` — MIT
- `supports-color@7.2.0` — MIT
- `supports-color@8.1.1` — MIT
- `symbol-tree@3.2.4` — MIT
- `tabbable@6.4.0` — MIT
- `tagged-tag@1.0.0` — MIT
- `temp@0.9.4` — MIT
- `temp-file@3.4.0` — MIT
- `tiny-async-pool@1.3.0` — MIT
- `tiny-invariant@1.3.3` — MIT
- `tinybench@2.9.0` — MIT
- `tinyexec@1.1.1` — MIT
- `tinyglobby@0.2.16` — MIT
- `tinyrainbow@3.1.0` — MIT
- `tldts@7.0.28` — MIT
- `tldts-core@7.0.28` — MIT
- `tmp@0.2.5` — MIT
- `tmp-promise@3.0.3` — MIT
- `tr46@6.0.0` — MIT
- `tree-kill@1.2.2` — MIT
- `ts-api-utils@2.5.0` — MIT
- `tsx@4.22.3` — MIT
- `type-check@0.4.0` — MIT
- `type-fest@0.13.1` — (MIT OR CC0-1.0)
- `type-fest@5.6.0` — (MIT OR CC0-1.0)
- `typescript-eslint@8.59.0` — MIT
- `undici@6.25.0` — MIT
- `undici@7.25.0` — MIT
- `undici-types@7.16.0` — MIT
- `undici-types@7.19.2` — MIT
- `universalify@0.1.2` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `universalify@2.0.1` — MIT
- `update-browserslist-db@1.2.3` — MIT
- `use-callback-ref@1.3.3` — MIT
- `use-sidecar@1.1.3` — MIT
- `use-sync-external-store@1.6.0` — MIT
- `utf8-byte-length@1.0.5` — (WTFPL OR MIT)
- `verror@1.10.1` — MIT
- `victory-vendor@37.3.6` — MIT AND ISC
- `vite@6.4.2` — MIT
- `vite@8.0.10` — MIT
- `vitest@4.1.5` — MIT
- `w3c-xmlserializer@5.0.0` — MIT
- `wait-on@8.0.5` — MIT
- `whatwg-mimetype@5.0.0` — MIT
- `whatwg-url@16.0.1` — MIT
- `why-is-node-running@2.3.0` — MIT
- `word-wrap@1.2.5` — MIT
- `wrap-ansi@7.0.0` — MIT
- `xmlbuilder@15.1.1` — MIT
- `xmlchars@2.2.0` — MIT
- `yargs@17.7.2` — MIT
- `yauzl@2.10.0` — MIT
- `yocto-queue@0.1.0` — MIT
- `zod@4.3.6` — MIT
- `zod-validation-error@4.0.2` — MIT
- `zustand@5.0.12` — MIT

### Apache-2.0

- `@eslint/config-array@0.23.5` — Apache-2.0
- `@eslint/config-helpers@0.5.5` — Apache-2.0
- `@eslint/core@1.2.1` — Apache-2.0
- `@eslint/object-schema@3.0.5` — Apache-2.0
- `@eslint/plugin-kit@0.7.1` — Apache-2.0
- `@humanfs/core@0.19.2` — Apache-2.0
- `@humanfs/node@0.16.8` — Apache-2.0
- `@humanfs/types@0.15.0` — Apache-2.0
- `@humanwhocodes/module-importer@1.0.1` — Apache-2.0
- `@humanwhocodes/retry@0.4.3` — Apache-2.0
- `@malept/cross-spawn-promise@2.0.0` — Apache-2.0
- `aria-query@5.3.0` — Apache-2.0
- `baseline-browser-mapping@2.10.21` — Apache-2.0
- `detect-libc@2.1.2` — Apache-2.0
- `ejs@3.1.10` — Apache-2.0
- `eslint-visitor-keys@3.4.3` — Apache-2.0
- `eslint-visitor-keys@5.0.1` — Apache-2.0
- `expect-type@1.3.0` — Apache-2.0
- `exponential-backoff@3.1.3` — Apache-2.0
- `filelist@1.0.6` — Apache-2.0
- `jake@10.9.4` — Apache-2.0
- `rxjs@7.8.2` — Apache-2.0
- `sumchecker@3.0.1` — Apache-2.0
- `typescript@6.0.3` — Apache-2.0
- `xml-name-validator@5.0.0` — Apache-2.0

### BSD

- `@electron/osx-sign@1.3.3` — BSD-2-Clause
- `@electron/windows-sign@1.2.2` — BSD-2-Clause
- `@hapi/address@5.1.1` — BSD-3-Clause
- `@hapi/formula@3.0.2` — BSD-3-Clause
- `@hapi/hoek@11.0.7` — BSD-3-Clause
- `@hapi/pinpoint@2.0.1` — BSD-3-Clause
- `@hapi/tlds@1.1.6` — BSD-3-Clause
- `@hapi/topo@6.0.2` — BSD-3-Clause
- `@mapbox/tiny-sdf@2.2.0` — BSD-2-Clause
- `@mapbox/unitbezier@0.0.1` — BSD-2-Clause
- `@mapbox/vector-tile@2.0.4` — BSD-3-Clause
- `d3-ease@3.0.1` — BSD-3-Clause
- `dotenv@16.6.1` — BSD-2-Clause
- `dotenv-expand@11.0.7` — BSD-2-Clause
- `entities@8.0.0` — BSD-2-Clause
- `eslint-scope@9.1.2` — BSD-2-Clause
- `espree@11.2.0` — BSD-2-Clause
- `esquery@1.7.0` — BSD-3-Clause
- `esrecurse@4.3.0` — BSD-2-Clause
- `estraverse@5.3.0` — BSD-2-Clause
- `esutils@2.0.3` — BSD-2-Clause
- `extract-zip@2.0.1` — BSD-2-Clause
- `global-agent@3.0.0` — BSD-3-Clause
- `http-cache-semantics@4.2.0` — BSD-2-Clause
- `ieee754@1.2.1` — BSD-3-Clause
- `joi@18.1.2` — BSD-3-Clause
- `maplibre-gl@5.24.0` — BSD-3-Clause
- `pbf@4.0.1` — BSD-3-Clause
- `react-transition-group@4.4.5` — BSD-3-Clause
- `roarr@2.15.4` — BSD-3-Clause
- `source-map@0.6.1` — BSD-3-Clause
- `source-map-js@1.2.1` — BSD-3-Clause
- `sprintf-js@1.1.3` — BSD-3-Clause
- `tough-cookie@6.0.1` — BSD-3-Clause
- `tslib@2.8.1` — 0BSD
- `uri-js@4.4.1` — BSD-2-Clause
- `webidl-conversions@8.0.1` — BSD-2-Clause

### ISC

- `@isaacs/fs-minipass@4.0.1` — ISC
- `@mapbox/point-geometry@1.1.0` — ISC
- `@mapbox/whoots-js@3.1.0` — ISC
- `@maplibre/geojson-vt@5.0.4` — ISC
- `@maplibre/geojson-vt@6.1.0` — ISC
- `@maplibre/maplibre-gl-style-spec@24.8.5` — ISC
- `abbrev@4.0.0` — ISC
- `at-least-node@1.0.0` — ISC
- `cliui@8.0.1` — ISC
- `d3-array@3.2.4` — ISC
- `d3-color@3.1.0` — ISC
- `d3-format@3.1.2` — ISC
- `d3-interpolate@3.0.1` — ISC
- `d3-path@3.1.0` — ISC
- `d3-scale@4.0.2` — ISC
- `d3-shape@3.2.0` — ISC
- `d3-time@3.1.0` — ISC
- `d3-time-format@4.1.0` — ISC
- `d3-timer@3.0.1` — ISC
- `earcut@3.0.2` — ISC
- `electron-to-chromium@1.5.344` — ISC
- `flatted@3.4.2` — ISC
- `fs.realpath@1.0.0` — ISC
- `get-caller-file@2.0.5` — ISC
- `glob@7.2.3` — ISC
- `glob-parent@6.0.2` — ISC
- `graceful-fs@4.2.11` — ISC
- `hosted-git-info@4.1.0` — ISC
- `inflight@1.0.6` — ISC
- `inherits@2.0.4` — ISC
- `internmap@2.0.3` — ISC
- `isexe@2.0.0` — ISC
- `json-stringify-safe@5.0.1` — ISC
- `kdbush@4.0.2` — ISC
- `lru-cache@5.1.1` — ISC
- `lru-cache@6.0.0` — ISC
- `lucide-react@1.11.0` — ISC
- `minimatch@3.1.5` — ISC
- `minimatch@3.1.5` — ISC
- `minimatch@3.1.5` — ISC
- `minimatch@5.1.9` — ISC
- `minimatch@9.0.9` — ISC
- `nopt@9.0.0` — ISC
- `once@1.4.0` — ISC
- `picocolors@1.1.1` — ISC
- `potpack@2.1.0` — ISC
- `proc-log@6.1.0` — ISC
- `quickselect@3.0.0` — ISC
- `rimraf@2.6.3` — ISC
- `sanitize-filename@1.6.4` — WTFPL OR ISC
- `saxes@6.0.0` — ISC
- `semver@5.7.2` — ISC
- `semver@6.3.1` — ISC
- `semver@6.3.1` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `semver@7.7.4` — ISC
- `siginfo@2.0.0` — ISC
- `signal-exit@3.0.7` — ISC
- `supercluster@8.0.1` — ISC
- `tinyqueue@3.0.0` — ISC
- `which@2.0.2` — ISC
- `which@5.0.0` — ISC
- `which@6.0.1` — ISC
- `wrappy@1.0.2` — ISC
- `y18n@5.0.8` — ISC
- `yallist@3.1.1` — ISC
- `yallist@4.0.0` — ISC
- `yargs-parser@21.1.1` — ISC

### MPL

- `lightningcss@1.32.0` — MPL-2.0
- `lightningcss-android-arm64@1.32.0` — MPL-2.0
- `lightningcss-darwin-arm64@1.32.0` — MPL-2.0
- `lightningcss-darwin-x64@1.32.0` — MPL-2.0
- `lightningcss-freebsd-x64@1.32.0` — MPL-2.0
- `lightningcss-linux-arm-gnueabihf@1.32.0` — MPL-2.0
- `lightningcss-linux-arm64-gnu@1.32.0` — MPL-2.0
- `lightningcss-linux-arm64-musl@1.32.0` — MPL-2.0
- `lightningcss-linux-x64-gnu@1.32.0` — MPL-2.0
- `lightningcss-linux-x64-musl@1.32.0` — MPL-2.0
- `lightningcss-win32-arm64-msvc@1.32.0` — MPL-2.0
- `lightningcss-win32-x64-msvc@1.32.0` — MPL-2.0

### BlueOak-1.0.0

- `chownr@3.0.0` — BlueOak-1.0.0
- `isexe@3.1.5` — BlueOak-1.0.0
- `isexe@4.0.0` — BlueOak-1.0.0
- `lru-cache@11.3.5` — BlueOak-1.0.0
- `minimatch@10.2.5` — BlueOak-1.0.0
- `minipass@7.1.3` — BlueOak-1.0.0
- `sax@1.6.0` — BlueOak-1.0.0
- `tar@7.5.13` — BlueOak-1.0.0
- `yallist@5.0.0` — BlueOak-1.0.0

### CC-BY-4.0

- `caniuse-lite@1.0.30001790` — CC-BY-4.0

### CC0-1.0

- `mdn-data@2.27.1` — CC0-1.0

### Python-2.0

- `argparse@2.0.1` — Python-2.0

### WTFPL

- `truncate-utf8-bytes@1.0.2` — WTFPL

## Backend (Python, direct requirements)

### MIT

- `django-allauth@65.14.1` — MIT
- `django-stubs@5.1.1` — MIT
- `fitdecode@0.11.0` — MIT
- `djangorestframework-simplejwt@5.5.1` — MIT
- `gunicorn@23.0.0` — MIT
- `Pillow@12.2.0` — MIT-Camera
- `pluggy@1.5.0` — MIT
- `pydantic@2.10.6` — MIT
- `redis@5.2.1` — MIT
- `sendgrid@6.11.0` — MIT
- `sentry-sdk@2.22.0` — MIT
- `stripe@11.5.0` — MIT

### Apache-2.0

- `cryptography@>=41.0.0` — Apache-2.0 OR BSD-3-Clause
- `firebase-admin@7.4.0` — Apache License 2.0
- `requests@2.33.0` — Apache-2.0

### BSD

- `celery@5.4.0` — BSD-3-Clause
- `dj-database-url@3.1.2` — BSD-3-Clause
- `django@4.2.30` — BSD-3-Clause
- `django-celery-beat@2.6.0` — BSD
- `django-celery-results@2.5.1` — BSD
- `djangorestframework@3.15.2` — BSD
- `djangorestframework-gis@1.1` — BSD
- `drf-spectacular@0.28.0` — BSD
- `python-dotenv@1.2.2` — BSD-3-Clause
- `scikit-learn@1.5.0` — new BSD

### PSF-2.0

- `defusedxml@0.7.1` — PSF-2.0

### LGPL

- `psycopg2-binary@2.9.12` — LGPL with exceptions

### Copyright (c) 2005-2023, NumPy Developers.

- `numpy@1.26.4` — Copyright (c) 2005-2023, NumPy Developers.

### Location: C:\Users\akarn\AppData\Local\Programs\Python\Python312\Lib\site-packages

- `django-cors-headers@4.7.0` — Location: C:\Users\akarn\AppData\Local\Programs\Python\Python312\Lib\site-packages
- `django-filter@24.3` — Location: C:\Users\akarn\AppData\Local\Programs\Python\Python312\Lib\site-packages
- `whitenoise@6.9.0` — Location: C:\Users\akarn\AppData\Local\Programs\Python\Python312\Lib\site-packages

## Bundled font licenses and required attributions

Texts below are copied verbatim from the installed packages (pnpm tree). Exceptions are owner-approved for the exact name@version and license expression only.

### Press Start 2P font (@expo-google-fonts/press-start-2p) — `@expo-google-fonts/press-start-2p@0.4.1` (MIT AND OFL-1.1)

Approved 2026-12-18 (zatwierdzone przez właściciela): Czcionka Press Start 2P (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.

```text
Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), with Reserved Font Name "Press Start 2P".

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### Silkscreen font (@expo-google-fonts/silkscreen) — `@expo-google-fonts/silkscreen@0.4.2` (MIT AND OFL-1.1)

Approved 2026-12-18 (zatwierdzone przez właściciela): Czcionka Silkscreen (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.

```text
Copyright 2001 The Silkscreen Project Authors (https://github.com/googlefonts/silkscreen)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### VT323 font (@expo-google-fonts/vt323) — `@expo-google-fonts/vt323@0.4.1` (MIT AND OFL-1.1)

Approved 2026-12-18 (zatwierdzone przez właściciela): Czcionka VT323 (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.

```text
Copyright 2011, The VT323 Project Authors (peter.hull@oikoi.com)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### caniuse-lite (build tooling, not shipped in the app bundle) — `caniuse-lite@1.0.30001810` (CC-BY-4.0)

Approved 2026-12-18 (zatwierdzone przez właściciela): Dane o wsparciu przeglądarek używane wyłącznie w narzędziach budowania (browserslist/babel); CC-BY-4.0 wymaga atrybucji, która jest w THIRD_PARTY_NOTICES.md.

caniuse-lite 1.0.30001810 — A smaller version of caniuse-db, with only the essentials!
Author: Ben Briggs; repository: https://github.com/browserslist/caniuse-lite.
Licensed under Creative Commons Attribution 4.0 International (CC-BY-4.0): https://creativecommons.org/licenses/by/4.0/
Full license text: the `LICENSE` file shipped in the package.

## Bundled fonts outside pnpm packages

Texts below are copied verbatim from the files in the repository.

### Instrument Sans font — `mobile/assets/fonts` (OFL-1.1)

Source: https://github.com/Instrument/instrument-sans. The copyright notice is the first line of the text.

```text
Copyright 2022 The Instrument Sans Project Authors (https://github.com/Instrument/instrument-sans)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### Roboto Medium font, digits only — `androidx.media3:media3-ui@1.8.0` (Apache-2.0)

Copyright 2011 Google Inc. All Rights Reserved. In the Android app only, as `res/font/roboto_medium_numbers.ttf` of the library used by `expo-audio`.

```text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```

## License policy

Production releases must not ship with **unreviewed** GPL/AGPL or unknown licenses.
LGPL dependencies (e.g. psycopg2-binary) require legal review for distribution model.
Run `node scripts/compliance/generate-third-party-notices.mjs --check` in CI to flag blockers.
