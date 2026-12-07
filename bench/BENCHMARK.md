# Benchmarks

Throughput and cold-start benchmarks for `fastify-lor-zod` against the other Fastify + Zod type providers. Reproduce with `pnpm bench` (all providers) or `pnpm bench:lib` (this library only).

Providers compared:

- **`fastify-lor-zod`** — this library. `lor-zod` is the default `serializerCompiler`, `lor-zod (parse)` is `parseSerializerCompiler`, and `lor-zod (fast)` is `fastSerializerCompiler`.
- **`type-provider-zod`** — fastify-type-provider-zod 7.0.0
- **`@fastify/type-provider-zod`** — 1.0.3
- **`zod-openapi`** — fastify-zod-openapi 5.7.0

## Serialization throughput

ops/sec, higher is better:

| Scenario | lor-zod | lor-zod (parse) | lor-zod (fast) | type-provider-zod | @fastify/type-provider-zod | zod-openapi |
| -------- | ------- | --------------- | -------------- | ----------------- | -------------------------- | ----------- |
| Simple object | 727K | 735K | 1.59M | 638K | 646K | 768K |
| Simple object + date codec | 367K | Unsupported | Unsupported | 370K | 368K | Unsupported |
| Nested (10 items) | 86K | 87K | 220K | 79K | 79K | 86K |
| Nested + money codec | 77K | Unsupported | Unsupported | 77K | 78K | Unsupported |
| Discriminated union | 1.46M | 1.44M | 1.66M | 1.33M | 1.34M | 983K |
| Recursive tree | 550K | 546K | 2.64M | 498K | 501K | 584K |
| Large array (1000 items) | 1,224 | 1,233 | 2,519 | 1,138 | 1,138 | 1,158 |
| One-way transform in response[^transform] | 2.71M | — | Unsupported | Unsupported | Unsupported | Unsupported |

For non-codec schemas, `serializerCompiler` auto-detects and matches `parseSerializerCompiler` speed. For codec schemas, it automatically uses `safeEncode`.

## Validation throughput — success path

All libraries are closely matched; differences are within run-to-run variance. ops/sec, higher is better:

| Scenario | lor-zod | type-provider-zod | @fastify/type-provider-zod | zod-openapi |
| -------- | ------- | ----------------- | -------------------------- | ----------- |
| Simple object | 1.06M | 1.06M | 1.06M | 1.06M |
| Nested (10 items) | 167K | 168K | 165K | 166K |
| Discriminated union | 2.56M | 2.56M | 2.50M | 2.39M |
| Recursive tree | 782K | 774K | 775K | 763K |
| Headers (loose object)[^coercion] | 3.74M | 3.77M | 3.71M | 3.43M |
| Params (string coercion)[^coercion] | 9.79M | 10.02M | 9.67M | 8.08M |

## Validation throughput — error path

Rejected and retried requests, where lazy, frame-less error construction pays off. Zod 4.6 builds `safeParse` errors lazily too, so the remaining lead comes from skipping stack-frame capture and the issue-mapping path. ops/sec, higher is better:

| Scenario | lor-zod | type-provider-zod | @fastify/type-provider-zod | zod-openapi |
| -------- | ------- | ----------------- | -------------------------- | ----------- |
| Single issue | 459K | 400K | 398K | 132K |
| Many nested issues | 64K | 59K | 60K | 9K |
| Discriminated union | 1.02M | 799K | 801K | 169K |
| Single-value array querystring[^retry] | 989K | 726K | 736K | 94K |

## Cold start — 50 routes

App build, ready, and first OpenAPI spec generation (full startups/sec, higher is better; distinct schemas per route, so schema-keyed caches stay cold):

| Scenario | lor-zod | type-provider-zod | @fastify/type-provider-zod | zod-openapi |
| -------- | ------- | ----------------- | -------------------------- | ----------- |
| 50-route cold start | 133 | 121 | 123 | 110 |

## Environment & reproducibility

Measured on Apple M3 Max, Node.js 24.14.1, Zod 4.6.7, against fastify-type-provider-zod 7.0.0, @fastify/type-provider-zod 1.0.3, and fastify-zod-openapi 5.7.0 (run of 2026-12-07). The error-path advantage reproduces at roughly 1.1--1.6x on Linux x64 (Intel i7-8700) and Intel macOS (i9-9980HK), with a single-scenario floor of 1.08x; the 50-route cold start leads both fastify-type-provider-zod forks on all three machines (1.05--1.10x).

Reproduce:

- `pnpm bench` — all providers
- `pnpm bench:lib` — this library only
- `pnpm bench -t "Cold start"` — one scenario group (`-t` matches the group name)
- `pnpm bench:memory` — error-path GC / memory profile

[^transform]: One-way transforms in response schemas: fastify-type-provider-zod 7 and @fastify/type-provider-zod throw at request time (`safeEncode` cannot run one-way transforms; upstream [#208](https://github.com/turkerdev/fastify-type-provider-zod/issues/208) regressed in v7), and fastify-zod-openapi rejects the schema at startup. lor-zod detects transforms at compile time and serializes them via `safeParse`; its parse variant shares that code path (not benched separately). The fast variant rejects codec, transform, and preprocess schemas at route registration (`fast-json-stringify` cannot execute them) — hence "Unsupported" in the codec and transform rows.

[^coercion]: lor-zod's headers and params numbers include its single-value array-coercion wrapper ([#151](https://github.com/turkerdev/fastify-type-provider-zod/issues/151)) — a feature the others lack; its overhead is not measurable.

[^retry]: lor-zod parses twice and returns 200 (single values are coerced into arrays, [#151](https://github.com/turkerdev/fastify-type-provider-zod/issues/151)); the others reject with 400 after one parse.
