# fastify-lor-zod

## 0.10.0

### Minor Changes

- [`91983f8`](https://github.com/drudolf/fastify-lor-zod/commit/91983f8) Raise the Fastify peer dependency floor to `>=5.11.0 <6` (was `>=5.7.0 <6`).
  
  Fastify before 5.11.0 applied a validator's result only when the parsed value was truthy. A request part whose schema parsed to `0`, `''`, `false`, or `null` — for example a `z.coerce.number()` body receiving `"0"`, or a body transform returning `false` — therefore reached the handler as the raw, unparsed input while the inferred type promised the parsed one. Fastify 5.11.0 fixed this (fastify/fastify#6483); the validator compiler cannot work around it because it never sees the request object. Object bodies, querystring, params, and headers were not affected.
  
  Consumers on Fastify 5.7 – 5.10 need to upgrade Fastify; 5.12.8 or later is recommended, since it also carries the 2026 security fixes.

### Patch Changes

- [`d2536eb`](https://github.com/drudolf/fastify-lor-zod/commit/d2536eb) `validatorCompiler` now rejects non-Zod request schemas at startup.
  
  Fastify passes any schema value to a custom validator compiler unchanged, and since Fastify 5.12.2 that includes the JSON Schema booleans `true` and `false`. The compiler used to accept such a route and then answer every request with a 500 (`Cannot read properties of undefined (reading 'run')`). It now throws while the route is registered, naming the method, URL, and request part, so `app.ready()` / `app.listen()` fails with a clear message.
  
  Also documents that Zod header schemas must use lowercase keys: Fastify lowercases header names only in plain JSON Schemas, so a key such as `'X-Api-Key'` never matches a request.

## 0.9.3

### Patch Changes

- [`0c80c74`](https://github.com/drudolf/fastify-lor-zod/commit/0c80c74) perf: skip stack-frame capture when constructing validation errors. Zod 4.6 made `safeParse` errors lazy and frame-less, which erased the validator's error-path lead; `LorZodError` now suppresses frame capture the same way. Rejected requests are 1.3x to 4.8x faster than in the previous release on Zod 4.6, depending on the scenario, and ahead of the other providers again on every machine measured. `error.stack` keeps its `ZodError: <message>` header.

## 0.9.2

### Patch Changes

- [`4427dc9`](https://github.com/drudolf/fastify-lor-zod/commit/4427dc9) Harden the development dependency tree via `pnpm.overrides`, clearing the last two Dependabot advisories.
  
  Pin patched transitive build/test dependencies: `fast-uri@3` → 3.1.5 (GHSA-7p8r-x3mc-p8w7) and `find-my-way@9` → 9.7.0 (GHSA-c96f-x56v-gq3h). Dev-scope only — `fastify` is a peer dependency and `pnpm.overrides` does not propagate to installs, so the published package and its consumers are unaffected.
- [`c355be1`](https://github.com/drudolf/fastify-lor-zod/commit/c355be1) Reduce `as` type assertions in the OpenAPI transform layer by tightening types at
  their source rather than casting at each use: a local `responseSchemas` accumulator,
  an `isRecord` guard on the response slot, `Object.entries` for the extra-props loop,
  a `content`-narrowed `isContentTypeWrapper` predicate, and an `isRecordArray` guard
  in the OAS 3.0 downgrade. Internal refactor — no API or output change (100% coverage
  preserved).

## 0.9.1

### Patch Changes

- [`a2735bf`](https://github.com/drudolf/fastify-lor-zod/commit/a2735bf) Widen the peer dependency ranges and cap every major we test against: Fastify
  `>=5.7.0 <6` (was `>=5.8.5`), fast-json-stringify `>=6.0.0 <8` (was `>=6.3.0`),
  and @fastify/swagger `>=9.7.0 <10` (was `>=9.7.0`). A CI matrix verifies typecheck
  and the test suite against the lowest and highest supported version of each peer.
  The upper bounds stop consumers from silently pulling in an untested future major
  (Fastify 6, fast-json-stringify 8, @fastify/swagger 10), matching the existing
  `zod >=4.4.1 <5` cap.

## 0.9.0

### Minor Changes

- [`ecf2770`](https://github.com/drudolf/fastify-lor-zod/commit/ecf2770) fix: `fastSerializerCompiler` rejects codec, transform, and preprocess response schemas at route registration

  **Breaking for affected setups:** apps that register `fastSerializerCompiler`
  (globally or per route) together with response schemas containing codecs,
  one-way transforms, or preprocess steps now **fail at startup**
  (`app.ready()` rejects) instead of booting. Previously these setups silently
  emitted wrong JSON — `fast-json-stringify` cannot execute codec encode
  functions, transforms, or preprocess steps (e.g. a money codec serialized raw
  cents instead of the encoded `"$12.99"` wire format).

  **Migration:** switch those routes (or the global serializer) to the default
  `serializerCompiler`, which handles codecs via `safeEncode` and transforms via
  `safeParse`. There is deliberately no bypass flag.

  Unaffected: plain schemas, `.default()` values (applied by
  fast-json-stringify), and refinement-only pipes continue to work. `.catch()`
  fallbacks were never applied by the fast serializer; an unconvertible value
  throws at serialization time.

- [`505e84d`](https://github.com/drudolf/fastify-lor-zod/commit/505e84d) perf: ~3x faster validation error construction in the validator compiler

  The validator now runs Zod's parser core directly and constructs validation
  errors lazily instead of paying classic `ZodError` construction cost (eager
  pretty-printed message, per-instance closures) on every failed request.

  - The returned error remains ZodError-compatible for construct-then-read
    usage: `instanceof z.ZodError`, `instanceof Error`, `.issues`, `.message`
    (byte-identical, computed lazily on first access), `.format()`,
    `.flatten()`, `.name`, plus the documented `.validation` / `.input`
    augmentation. After mutation via `addIssue`/`addIssues`, `.message`
    reflects the current issues at read time instead of being re-materialized
    eagerly.
  - A one-time self-check at module load round-trips a probe schema through the
    fast path and compares it against a `schema.safeParse` baseline; on any
    mismatch the validator falls back to plain `schema.safeParse` and emits a
    process warning.
  - The `zod` peer range is now capped to `>=4.4.1 <5` (the fast path relies on
    verified Zod v4 internals).

- [`ba44605`](https://github.com/drudolf/fastify-lor-zod/commit/ba44605) **BREAKING:** the `{ description, properties: ZodSchema }` response wrapper is removed.
  Use Zod v4's `.meta({ description: '...' })` directly on the response schema.

  The schema-transform now lifts a response slot's `.meta({ description })` onto the
  OAS response object (`responses.<code>.description`). Works for inline, registered,
  and chained-on-registered schemas.

  ```ts
  // Before
  response: {
    200: { description: 'Healthy', properties: HealthSchema },
  }

  // After
  response: {
    200: HealthSchema.meta({ description: 'Healthy' }),
  }
  ```

  Behavioral notes:

  - For registered schemas with their own `.meta({ description })`, the description
    is also auto-lifted by default (the component's description doubles as the
    response label). Disable with the new `liftSchemaDescriptionToResponse: false`
    option on `createJsonSchemaTransform` for strict OAS semantics.
  - The component's intrinsic description is never overwritten by route-level chains.
  - Chaining `.meta({ description })` at the route slot always wins, even in strict
    mode, since the chained instance has no id of its own.

  Side effects:

  - Fixes upstream issue #212 — the serializer compiler types are restored from
    `FastifySerializerCompiler<ZodType | { properties: ZodType }>` (the union shape
    upstream blames for the ESLint `no-unsafe-argument` warning) back to the clean
    `FastifySerializerCompiler<z.ZodType>`.
  - Routes that still use the legacy wrapper form throw a clear migration error at
    startup with a pointer to MIGRATION.md.

### Patch Changes

- [`fc847d5`](https://github.com/drudolf/fastify-lor-zod/commit/fc847d5) Serializer types are now exactOptionalPropertyTypes-safe: plain optional and
  default/prefault response properties accept zod's undefined-inclusive output
  inference, while z.exactOptional() properties still reject explicit undefined.
  The package itself now compiles with exactOptionalPropertyTypes enabled.
- [`e89d4e4`](https://github.com/drudolf/fastify-lor-zod/commit/e89d4e4) perf: skip RFC 6901 escaping when path segments contain no special characters

  `mapIssueToValidationError` now builds the JSON pointer with a concatenation
  loop and only runs the escape regexes when a segment actually contains `~` or
  `/` — ~2.4x faster issue mapping on the validation error path. Output is
  byte-identical.

- [`957cf91`](https://github.com/drudolf/fastify-lor-zod/commit/957cf91) perf: share the `LorZodError` message accessor across instances to cut error-path GC pressure

  The fast validator's lazy-message error previously defined its `message`
  getter/setter as per-instance closures inside the constructor. Under error
  load these two closures per error were promoted to old space alongside the
  returned error, driving few-but-expensive major GCs — ~35x higher total GC
  pause than the encode-based providers despite winning wall time.

  The getter/setter are now shared module-level functions (dynamic `this`)
  referenced through one frozen descriptor, so no per-instance closures are
  allocated. `message` remains an own-enumerable accessor, so the observable
  error shape is unchanged: `instanceof`, `name`, lazy message, setter override,
  mutation reflection, and `JSON.stringify` layout all stay identical to classic
  `ZodError`.

  Measured (many-issue error path, `pnpm bench:memory`): GC pause per 20k
  validations drops from ~150ms to ~4ms — now on par with the other providers —
  while wall time also improves ~18%.

- [`32a2438`](https://github.com/drudolf/fastify-lor-zod/commit/32a2438) perf: resolve `safeParse` once at route registration in `createParseSerializerCompiler`

  Consistency cleanup: the parse-mode serializer now captures `schema.safeParse`
  at compile time, matching the pattern the default serializer compiler already
  uses. Saves a per-request property lookup (~28ns/call, measurable on small
  payloads and `z.lazy` schemas). No behavior change for supported usage —
  mutating `schema.safeParse` after route registration is not supported, same
  as with the default compiler.

- [`c0537d5`](https://github.com/drudolf/fastify-lor-zod/commit/c0537d5) perf: detect codecs and transforms in one schema traversal at route registration

  Simplification of the serializer compile path: the two independent tree
  traversals (`hasCodecInTree`, `hasTransformInTree`) are replaced by a single
  `pipeKindsInTree` walk with one WeakMap cache and frozen results — two files
  and a generic predicate factory deleted. Identical detection semantics; route
  registration for response schemas is roughly twice as fast in the detection
  step (~18µs saved per schema in isolation).

## 0.8.1

### Patch Changes

- [`fc847d5`](https://github.com/drudolf/fastify-lor-zod/commit/fc847d5) Serializer types are now exactOptionalPropertyTypes-safe: plain optional and
  default/prefault response properties accept zod's undefined-inclusive output
  inference, while z.exactOptional() properties still reject explicit undefined.
  The package itself now compiles with exactOptionalPropertyTypes enabled.

## 0.8.0

### Minor Changes

- [`ba44605`](https://github.com/drudolf/fastify-lor-zod/commit/ba44605) **BREAKING:** the `{ description, properties: ZodSchema }` response wrapper is removed.
  Use Zod v4's `.meta({ description: '...' })` directly on the response schema.

  The schema-transform now lifts a response slot's `.meta({ description })` onto the
  OAS response object (`responses.<code>.description`). Works for inline, registered,
  and chained-on-registered schemas.

  ```ts
  // Before
  response: {
    200: { description: 'Healthy', properties: HealthSchema },
  }

  // After
  response: {
    200: HealthSchema.meta({ description: 'Healthy' }),
  }
  ```

  Behavioral notes:

  - For registered schemas with their own `.meta({ description })`, the description
    is also auto-lifted by default (the component's description doubles as the
    response label). Disable with the new `liftSchemaDescriptionToResponse: false`
    option on `createJsonSchemaTransform` for strict OAS semantics.
  - The component's intrinsic description is never overwritten by route-level chains.
  - Chaining `.meta({ description })` at the route slot always wins, even in strict
    mode, since the chained instance has no id of its own.

  Side effects:

  - Fixes upstream issue #212 — the serializer compiler types are restored from
    `FastifySerializerCompiler<ZodType | { properties: ZodType }>` (the union shape
    upstream blames for the ESLint `no-unsafe-argument` warning) back to the clean
    `FastifySerializerCompiler<z.ZodType>`.
  - Routes that still use the legacy wrapper form throw a clear migration error at
    startup with a pointer to MIGRATION.md.

## 0.7.1

### Patch Changes

- [`25e7862`](https://github.com/drudolf/fastify-lor-zod/commit/25e7862) Fix silent skip of response validation when the route declares its response
  schema with the `{ description, properties: ZodType }` wrapper form (used to
  attach OAS metadata at the route level).

  Previously, `serializerCompiler`, `parseSerializerCompiler`, and
  `fastSerializerCompiler` checked for `_zod.def` directly on the wrapper object,
  found nothing, and fell through to bare `JSON.stringify(data)` — producing
  no validation, no codec encoding, and no field stripping. The OpenAPI doc
  generation already supported this wrapper form, so the bug was silent: docs
  looked correct but responses were not validated.

  All three serializer compilers now unwrap `{ properties: ZodType }` before
  inspecting the schema, matching upstream `fastify-type-provider-zod` parity.
  Their public types widen from `FastifySerializerCompiler<z.ZodType>` to
  `FastifySerializerCompiler<z.ZodType | { properties: z.ZodType }>`.

- [`7e0e711`](https://github.com/drudolf/fastify-lor-zod/commit/7e0e711) Internal cleanup: simplify two helpers in the OpenAPI transform layer.

  `transformContentTypes` (`src/openapi/schema-transform.ts`) replaces a nested
  if/else that duplicated the non-Zod fallback in two places with a single guard
  clause, flattening one level of nesting.

  `jsonSchemaToOAS30` (`src/openapi/zod-to-openapi.ts`) extracts a small
  `recurseRecord(key)` helper to share the previously duplicated recursion over
  `properties` and `definitions`.

  No behavior change. All public APIs unchanged.

## 0.7.0

### Minor Changes

- [`eb128b5`](https://github.com/drudolf/fastify-lor-zod/commit/eb128b5) Expose `validation` and `validationContext` on `ResponseSerializationError`, mirroring the request-side error shape.

  Response schema failures now carry a Fastify-compatible `validation: FastifySchemaValidationError[]` array — each entry's `schemaPath` is prefixed `#/body/<path>`. A new `validationContext = 'body' as const` field identifies the failing HTTP part, matching `RequestValidationError.validationContext`. Shared error handlers can now treat request and response validation errors uniformly via `error.validation` + `error.validationContext`.

  `mapIssueToValidationError` relocated internally from `./validator/error.js` to `./utils/map-issue-to-validation-error.js`. The public export from the package root is unchanged — no consumer-visible break.

### Chores

- Bump dev dependencies: `@biomejs/biome` 2.4.11 → 2.4.12, `@seriousme/openapi-schema-validator` 2.8.0 → 2.9.0, `typescript` 6.0.2 → 6.0.3.

## 0.6.0

### Minor Changes

- [`a5346b0`](https://github.com/drudolf/fastify-lor-zod/commit/a5346b0) Auto-coerce single querystring/params/headers values into arrays when the schema expects `z.array(...)` (#151).

  Fastify's default querystring parser returns `"a"` for `?tags=a` but `["a","b"]` for `?tags=a&tags=b`. Users writing `z.array(z.string())` hit a 400 on the single-value case. The validator now retries failed parses, wrapping non-array values in `[value]` at paths where Zod reported `expected: 'array'`. Uses Zod's own issue codes as the oracle — no schema tree walking, so wrapper variants (`.optional()`, `.nullable()`, `.default()`, `.min()`) are handled uniformly.

  Applied only to `querystring`, `params`, and `headers`. Body is unaffected — JSON payloads are never ambiguous. `z.tuple` and `z.set` are deliberately excluded; they emit different `expected` values.

  **Behavior change:** requests that previously returned 400 for single-value array querystrings now succeed. If any downstream code relied on that 400, it will need updating.

## 0.5.1

### Patch Changes

- [`b9727df`](https://github.com/drudolf/fastify-lor-zod/commit/b9727df) Tighten README intro and relocate upstream issues table to MIGRATION.md. Update dev dependencies.

## 0.5.0

### Minor Changes

- [`7ea01ed`](https://github.com/drudolf/fastify-lor-zod/commit/7ea01ed) ### Structural response serializer types

  Response schema handler return types are now resolved per-field via structural recursion instead of a single top-level heuristic. Codec fields map to `z.output` (the domain type for `safeEncode`), transform fields map to `z.input` (the parse input for `safeParse`), and `.default()` / `.optional()` fields become optional so Zod can apply defaults during serialization.

  **Migration:** Most handlers need no changes. If you relied on the previous whole-schema `z.input`/`z.output` heuristic, per-field resolution may change the expected return type — let TypeScript guide you.

  ### Features

  - **`httpStatus` on `ResponseSerializationError`** — includes the HTTP status code that triggered serialization failure, surfaced in both the error object and its message
  - **Custom `replacer` for `createSerializerCompiler`** — pass a `JSON.stringify` replacer function (e.g. for redacting sensitive fields) via `createSerializerCompiler({ replacer })`

  ### Fixes

  - **RFC 6901 JSON Pointer escaping** — validation error `instancePath` and `schemaPath` now escape `~` → `~0` and `/` → `~1` per RFC 6901
  - **Pipe traversal for nested codecs** — codecs inside `z.pipe()` (e.g. `z.string().pipe(dateCodec)`) are now discovered by the schema tree walker
  - **Non-Zod response schema fallback** — all three serializer compilers (`safeEncode`, `safeParse`, `fast`) now fall back to `JSON.stringify` for non-Zod response schemas (e.g. Fastify description wrappers) instead of throwing
  - **Transform detection narrowed** — only actual `ZodTransform` pipes trigger transform-mode serialization; validation pipes like `z.string().pipe(z.string().min(1))` are no longer misclassified
  - **Mixed codec+transform guard** — response schemas mixing codec and one-way transform fields are rejected at boot with a clear error instead of failing opaquely at request time

## 0.4.4

### Features

- Include `httpStatus` in `ResponseSerializationError` — error messages now show which status code's schema failed (e.g. `Response serialization failed for GET /users/42 (status 200)`)
- Export `mapIssueToValidationError` for consumers building custom validator compilers

### Fixes

- Remove lodash-es dev dependency (security: code injection and prototype pollution CVEs)
- Bump Vite to 8.0.6 (security: path traversal and file read CVEs)

### Tests

- Verify reply type narrowing per status code via `reply.code()`
- Verify type inference in `preHandler` hook
- Expand schema metadata pass-through coverage (`security`, `operationId`, `deprecated`, `summary`)

## 0.4.3

### Patch Changes

- Re-enable declaration maps (`.d.ts.map`) alongside source files for working IDE "Go to Definition"

## 0.4.2

### Patch Changes

- Ship TypeScript source files for IDE "Go to Definition" support, matching Zod and fastify-type-provider-zod's approach
- Drop declaration maps (`.d.ts.map`) in favor of direct source resolution

## 0.4.1

### Patch Changes

- Export `mapIssueToValidationError` for consumers building custom validator compilers

## 0.4.0

### Breaking Changes

- **`RequestValidationError` is now an interface, not a class.** Use `isRequestValidationError()` type guard instead of `instanceof`. The validator compiler now augments the ZodError directly, eliminating Error constructor overhead.
- `.context` replaced by `.validationContext` (set by Fastify)
- `.code` (`'ERR_REQUEST_VALIDATION'`) removed — Fastify sets `.code` to `'FST_ERR_VALIDATION'`

**Migration:**

```diff
- import { RequestValidationError } from 'fastify-lor-zod';
+ import { isRequestValidationError } from 'fastify-lor-zod';

- if (error instanceof RequestValidationError) {
+ if (isRequestValidationError(error)) {
-   error.context
+   error.validationContext
```

### Performance

- Validation error path now matches turkerdev's end-to-end performance (previously 25% slower)
- Added cold build and error path benchmarks

## 0.3.0

### Minor Changes

- Support Node.js >= 22 (previously required >= 24)

### Patch Changes

- Fix trailing slash in `schemaPath` for root-level validation errors
- Fix OAS 3.0 key stripping — now recurses into `additionalProperties` and `definitions`
- Remove schema details from `ResponseSerializationError.message` (security)
- Improve error messages with `[fastify-lor-zod]` prefix and actionable context
- Remove dead `isObject` utility
- Rename `errors.ts` to `error.ts` in validator and serializer
- Update npm description and keywords for discoverability
- Add Node 22 to CI matrix

## 0.2.2

### Patch Changes

- Exclude test artifacts and declaration maps from published npm package
- Remove README injection from publish script (testing if npm caching was the root cause)

## 0.2.1

### Patch Changes

- Infer `req.body` type from content-type wrapper schemas. Body schemas using `{ content: { 'application/json': { schema: ZodType } } }` now produce a correctly typed union instead of `unknown`.

## 0.2.0

### Minor Changes

- [`0f3ce00`](https://github.com/drudolf/fastify-lor-zod/commit/0f3ce00) ### Features

  - **`RouteHandler` type utility** — define handlers in separate files while preserving full Zod type inference from the schema (`params`, `querystring`, `headers`, `body`, `response`)
  - **`error.input` on `RequestValidationError`** — exposes the original data that failed validation for easier debugging in error handlers
  - **Auto-detect input schema variants** — registered schemas with divergent input/output shapes (transforms, codecs, defaults) automatically get `{Id}Input` components in OpenAPI. The `withInputSchema` option is deprecated.

  ### Fixes

  - Fixed Biome ignoring all files inside git worktrees
  - Fixed missing README on npmjs.com (npm 11+ compatibility)

  ### Docs

  - Simplified OpenAPI/Swagger README section
  - Clarified when `transform` and `transformObject` are needed independently

## 0.1.7

### Patch Changes

- Fix missing README on npmjs.com — inject README content into package.json before publish (npm 11+ workaround)

## 0.1.6

### Patch Changes

- Switch from `pnpm publish` to `npm publish` to include README in registry metadata

## 0.1.5

### Patch Changes

- Auto-detect input schema variants for OpenAPI `{Id}Input` components (deprecates `withInputSchema`)
- Clarify when `transform` and `transformObject` are needed independently
- Fix Biome ignoring all files inside git worktrees

## 0.1.4

### Patch Changes

- [`cbc0013`](https://github.com/drudolf/fastify-lor-zod/commit/cbc0013) Internal improvements: refactor schema tree traversal utilities, simplify validation error mapping, improve test coverage and assertion style, fix CI sync workflow, and update README documentation.

## 0.1.3

### Patch Changes

- [`8de7f18`](https://github.com/drudolf/fastify-lor-zod/commit/8de7f18) Fix sync workflow to auto-resolve version conflicts when syncing releases into develop.

## 0.1.2

### Patch Changes

- [`3c0e28f`](https://github.com/drudolf/fastify-lor-zod/commit/3c0e28f) Add custom changelog generator with clickable commit links, migration guide, and updated benchmark results.

## 0.1.1

### Patch Changes

- 9723915: Add migration guide from fastify-type-provider-zod and update README stability notice for stable release.

## 0.1.0

### Minor Changes

- af45c2f: Add CommonJS output alongside ESM. The package now ships both `dist/index.js` (ESM) and `dist/index.cjs` (CJS), with `"require"` and `"import"` conditions in the `exports` field and a `"main"` field for legacy consumers.
- 1abdd1d: Export `ZodToJsonConfig` from the main entry point.

  Previously consumers who wanted to type the `zodToJsonConfig` option in `SchemaTransformOptions` had to import it from an internal submodule. It is now available directly from `fastify-lor-zod`.

- 1a32963: Fix serializer type provider to make `.default()` response fields optional

  `FastifyLorZodTypeProvider` previously mapped the serializer to `z.output`, which
  made fields with `.default()` appear as required in handler return types. Handlers
  could not omit defaulted fields without a type error, defeating the purpose of `.default()`.

  The serializer now uses `SerializerType<T>`: `z.input` when output is a subtype of input
  (plain schemas and `.default()` schemas — making defaulted fields optional), falling back
  to `z.output` for codec schemas (where `Date` diverges from `string`) and `z.preprocess`
  schemas (where input is `unknown`).

- 773cde9: Initial beta release of fastify-lor-zod.

  - Zod v4 type provider with full type inference for body, params, querystring, headers, and response
  - Three serializer compilers: safeEncode (codec support), safeParse (validation only), fast-json-stringify (no validation)
  - OpenAPI 3.0 and 3.1 schema generation via @fastify/swagger transform
  - Schema registry support with $ref component resolution
  - Custom error classes (RequestValidationError, ResponseSerializationError) with cause chaining
  - Typed plugin helpers (FastifyPluginAsyncZod, FastifyPluginCallbackZod)
  - Fixes issues from fastify-type-provider-zod

### Patch Changes

- 2b0f82a: Fix broken `$ref`s for registered body schemas when `withInputSchema` is `false` (the default).

  Previously, registered schemas used as request bodies always generated `$ref`s pointing to `{Id}Input` components, but those components are only added when `withInputSchema: true`. This produced invalid OpenAPI specs by default.

  Now, `withInputSchema` consistently controls both the component generation and the `$ref` naming: `false` (default) uses the output schema name for all `$ref`s; `true` uses `{Id}Input` for body `$ref`s and adds both variants to `components.schemas`.

- e4b9827: Include the field path in `schemaPath` for validation errors.

  Previously `schemaPath` was always `#/{httpPart}` (e.g. `#/body`), regardless of which field failed. It now includes the full issue path: `#/body/user/name`, `#/querystring/page`, etc. `instancePath` is unchanged.

- a4870e2: Fix incorrect TypeScript types for `jsonSchemaTransform` and `jsonSchemaTransformObject`. Both functions now correctly declare `SwaggerTransform<Schema>` and `SwaggerTransformObject` return types (imported from `@fastify/swagger`), removing the need for `@ts-expect-error` suppressions when registering the swagger plugin.
- c956faa: Prevent duplicate npm publish errors on release workflow reruns.
- 27d9f1b: Fix response description lost when schema resolves to a `$ref`. When using the wrapper syntax `{ description: '...', properties: RegisteredSchema }` where the inner schema is registered, the description now appears at the OpenAPI response object level instead of being discarded. A bare `$ref` is wrapped in `allOf` to comply with OpenAPI 3.0 which forbids sibling keys alongside `$ref`.

## 0.1.0-beta.13

### Patch Changes

- adcd3d1: Fix response description lost when schema resolves to a `$ref`. When using the wrapper syntax `{ description: '...', properties: RegisteredSchema }` where the inner schema is registered, the description now appears at the OpenAPI response object level instead of being discarded. A bare `$ref` is wrapped in `allOf` to comply with OpenAPI 3.0 which forbids sibling keys alongside `$ref`.

## 0.1.0-beta.12

### Minor Changes

- [#33](https://github.com/drudolf/fastify-lor-zod/pull/33) [`9d4d977`](https://github.com/drudolf/fastify-lor-zod/commit/9d4d977c9aa91864e0d3675da112a11c35f22223) Thanks [@drudolf](https://github.com/drudolf)! - Export `ZodToJsonConfig` from the main entry point.

  Previously consumers who wanted to type the `zodToJsonConfig` option in `SchemaTransformOptions` had to import it from an internal submodule. It is now available directly from `fastify-lor-zod`.

## 0.1.0-beta.11

### Patch Changes

- [#31](https://github.com/drudolf/fastify-lor-zod/pull/31) [`e4b9827`](https://github.com/drudolf/fastify-lor-zod/commit/e4b9827c83c80512c70770c9b93dcc356b3e2d8a) Thanks [@drudolf](https://github.com/drudolf)! - Include the field path in `schemaPath` for validation errors.

  Previously `schemaPath` was always `#/{httpPart}` (e.g. `#/body`), regardless of which field failed. It now includes the full issue path: `#/body/user/name`, `#/querystring/page`, etc. `instancePath` is unchanged.

## 0.1.0-beta.10

### Patch Changes

- [#29](https://github.com/drudolf/fastify-lor-zod/pull/29) [`2b0f82a`](https://github.com/drudolf/fastify-lor-zod/commit/2b0f82aea90f321781c9d4fb4106a06a0e666ad2) Thanks [@drudolf](https://github.com/drudolf)! - Fix broken `$ref`s for registered body schemas when `withInputSchema` is `false` (the default).

  Previously, registered schemas used as request bodies always generated `$ref`s pointing to `{Id}Input` components, but those components are only added when `withInputSchema: true`. This produced invalid OpenAPI specs by default.

  Now, `withInputSchema` consistently controls both the component generation and the `$ref` naming: `false` (default) uses the output schema name for all `$ref`s; `true` uses `{Id}Input` for body `$ref`s and adds both variants to `components.schemas`.

## 0.1.0-beta.9

### Minor Changes

- [#26](https://github.com/drudolf/fastify-lor-zod/pull/26) [`af45c2f`](https://github.com/drudolf/fastify-lor-zod/commit/af45c2f2eb67e166362cb294cb139b5059105b93) Thanks [@drudolf](https://github.com/drudolf)! - Add CommonJS output alongside ESM. The package now ships both `dist/index.js` (ESM) and `dist/index.cjs` (CJS), with `"require"` and `"import"` conditions in the `exports` field and a `"main"` field for legacy consumers.

## 0.1.0-beta.8

### Minor Changes

- [#23](https://github.com/drudolf/fastify-lor-zod/pull/23) [`1a32963`](https://github.com/drudolf/fastify-lor-zod/commit/1a32963b2d2e83d842dedd2fa2016e6576bb329f) Thanks [@drudolf](https://github.com/drudolf)! - Fix serializer type provider to make `.default()` response fields optional

  `FastifyLorZodTypeProvider` previously mapped the serializer to `z.output`, which
  made fields with `.default()` appear as required in handler return types. Handlers
  could not omit defaulted fields without a type error, defeating the purpose of `.default()`.

  The serializer now uses `SerializerType<T>`: `z.input` when output is a subtype of input
  (plain schemas and `.default()` schemas — making defaulted fields optional), falling back
  to `z.output` for codec schemas (where `Date` diverges from `string`) and `z.preprocess`
  schemas (where input is `unknown`).

## 0.1.0-beta.7

### Patch Changes

- [#21](https://github.com/drudolf/fastify-lor-zod/pull/21) [`a4870e2`](https://github.com/drudolf/fastify-lor-zod/commit/a4870e2a418fe2732ec395dbb4fba29c29978eb2) Thanks [@drudolf](https://github.com/drudolf)! - Fix incorrect TypeScript types for `jsonSchemaTransform` and `jsonSchemaTransformObject`. Both functions now correctly declare `SwaggerTransform<Schema>` and `SwaggerTransformObject` return types (imported from `@fastify/swagger`), removing the need for `@ts-expect-error` suppressions when registering the swagger plugin.

## 0.1.0-beta.6

### Patch Changes

- [#15](https://github.com/drudolf/fastify-lor-zod/pull/15) [`c956faa`](https://github.com/drudolf/fastify-lor-zod/commit/c956faa8dcbfec1d8522d0320be645c7bf8a2503) Thanks [@drudolf](https://github.com/drudolf)! - Prevent duplicate npm publish errors on release workflow reruns.

## 0.1.0-beta.5

### Minor Changes

- 773cde9: Initial beta release of fastify-lor-zod.

  - Zod v4 type provider with full type inference for body, params, querystring, headers, and response
  - Three serializer compilers: safeEncode (codec support), safeParse (validation only), fast-json-stringify (no validation)
  - OpenAPI 3.0 and 3.1 schema generation via @fastify/swagger transform
  - Schema registry support with $ref component resolution
  - Custom error classes (RequestValidationError, ResponseSerializationError) with cause chaining
  - Typed plugin helpers (FastifyPluginAsyncZod, FastifyPluginCallbackZod)
  - Fixes issues from fastify-type-provider-zod
