---
"fastify-lor-zod": patch
---

perf: skip stack-frame capture when constructing validation errors. Zod 4.6 made `safeParse` errors lazy and frame-less, which erased the validator's error-path lead; `LorZodError` now suppresses frame capture the same way. Rejected requests are 1.3x to 4.8x faster than in the previous release on Zod 4.6, depending on the scenario, and ahead of the other providers again on every machine measured. `error.stack` keeps its `ZodError: <message>` header.
