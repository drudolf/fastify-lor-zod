---
'fastify-lor-zod': minor
---

Raise the Fastify peer dependency floor to `>=5.11.0 <6` (was `>=5.7.0 <6`).

Fastify before 5.11.0 applied a validator's result only when the parsed value was truthy. A request part whose schema parsed to `0`, `''`, `false`, or `null` — for example a `z.coerce.number()` body receiving `"0"`, or a body transform returning `false` — therefore reached the handler as the raw, unparsed input while the inferred type promised the parsed one. Fastify 5.11.0 fixed this (fastify/fastify#6483); the validator compiler cannot work around it because it never sees the request object. Object bodies, querystring, params, and headers were not affected.

Consumers on Fastify 5.7 – 5.10 need to upgrade Fastify; 5.12.8 or later is recommended, since it also carries the 2026 security fixes.
