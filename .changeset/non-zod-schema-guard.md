---
'fastify-lor-zod': patch
---

`validatorCompiler` now rejects non-Zod request schemas at startup.

Fastify passes any schema value to a custom validator compiler unchanged, and since Fastify 5.12.2 that includes the JSON Schema booleans `true` and `false`. The compiler used to accept such a route and then answer every request with a 500 (`Cannot read properties of undefined (reading 'run')`). It now throws while the route is registered, naming the method, URL, and request part, so `app.ready()` / `app.listen()` fails with a clear message.

Also documents that Zod header schemas must use lowercase keys: Fastify lowercases header names only in plain JSON Schemas, so a key such as `'X-Api-Key'` never matches a request.
