import { serializerCompiler as fastifyOrgSerializer } from '@fastify/type-provider-zod';
import { serializerCompiler as turkerSerializer } from 'fastify-type-provider-zod';
import { serializerCompiler as samchungySerializer } from 'fastify-zod-openapi';
import { test } from 'vitest';

import {
  fastSerializerCompiler as lorZodFastSerializer,
  parseSerializerCompiler as lorZodParseSerializer,
  serializerCompiler as lorZodSerializer,
} from '../src/serializer/serializer.js';
import {
  compareSubjects,
  OrderSchema,
  OrderSchemaWithCodec,
  PaymentResponse,
  TreeNodeSchema,
  UserResponse,
  UserResponseWithCodec,
  UserResponseWithTransform,
  validOrderData,
  validOrderDataLarge,
  validOrderDataWithCodec,
  validPaymentSuccess,
  validTreeData,
  validUserResponseData,
  validUserResponseDataWithCodec,
  validUserResponseDataWithTransform,
} from './schemas.js';

let _result: unknown;

const compileOne = (s: typeof lorZodSerializer, schema: unknown, url: string) =>
  s({ schema, method: 'GET', url } as Parameters<typeof lorZodSerializer>[0]);

const compile = (
  serializers: Record<string, typeof lorZodSerializer>,
  schema: unknown,
  url: string,
) =>
  Object.fromEntries(
    Object.entries(serializers).map(([name, s]) => [name, compileOne(s, schema, url)]),
  );

const allProviders = {
  'fastify-lor-zod': lorZodSerializer,
  'fastify-lor-zod (parse)': lorZodParseSerializer,
  'fastify-lor-zod (fast)': lorZodFastSerializer,
  'fastify-type-provider-zod': turkerSerializer,
  '@fastify/type-provider-zod': fastifyOrgSerializer,
  'fastify-zod-openapi': samchungySerializer,
};

// Codec-capable serializers: lor-zod auto-detect plus the two encode-based
// competitors (fastify-type-provider-zod switched to safeEncode in v7). The
// parse variant and fastify-zod-openapi fail on Date objects. The fast
// variant is excluded: it rejects codec/transform/preprocess schemas at
// route registration (fast-json-stringify cannot execute them).
const codecProviders = {
  'fastify-lor-zod': lorZodSerializer,
  'fastify-type-provider-zod': turkerSerializer,
  '@fastify/type-provider-zod': fastifyOrgSerializer,
};

// Guard the codec inclusion: if a future release silently breaks codec
// round-trips, fail loudly instead of benching a wrong code path. Checks
// both a native-type codec (Date→ISO) and a custom encode function (money).
for (const [name, compiler] of Object.entries(codecProviders)) {
  const dateProbe = compileOne(compiler, UserResponseWithCodec, '/probe');
  const dateOutput = JSON.parse(dateProbe(validUserResponseDataWithCodec));
  if (dateOutput.createdAt !== '2025-01-01T00:00:00.000Z') {
    throw new Error(`[bench] ${name} failed the date-codec round-trip: ${dateOutput.createdAt}`);
  }
  const moneyProbe = compileOne(compiler, OrderSchemaWithCodec, '/probe');
  const moneyOutput = JSON.parse(moneyProbe(validOrderDataWithCodec));
  if (moneyOutput.totals.total !== '$355.89') {
    throw new Error(
      `[bench] ${name} failed the money-codec round-trip: ${moneyOutput.totals.total}`,
    );
  }
}

// --- Without codecs (auto-detect → safeParse) ---

const userSerializers = compile(allProviders, UserResponse, '/users/42');
const orderSerializers = compile(allProviders, OrderSchema, '/orders/1');

test('without codecs — simple object (UserResponse)', ({ bench }) =>
  compareSubjects(bench, userSerializers, validUserResponseData, (serialize, data) => {
    _result = serialize(data);
  }));

test('without codecs — deeply nested (Order, 10 items)', ({ bench }) =>
  compareSubjects(bench, orderSerializers, validOrderData, (serialize, data) => {
    _result = serialize(data);
  }));

// --- With codecs (auto-detect → safeEncode) ---
// Codec groups run only the codec-capable serializers (see codecProviders above).

const userCodecSerializers = compile(codecProviders, UserResponseWithCodec, '/users/42');
const orderCodecSerializers = compile(codecProviders, OrderSchemaWithCodec, '/orders/1');

test('with codecs — simple object (UserResponse + date codec)', ({ bench }) =>
  compareSubjects(
    bench,
    userCodecSerializers,
    validUserResponseDataWithCodec,
    (serialize, data) => {
      _result = serialize(data);
    },
  ));

test('with codecs — deeply nested (Order + money codec)', ({ bench }) =>
  compareSubjects(bench, orderCodecSerializers, validOrderDataWithCodec, (serialize, data) => {
    _result = serialize(data);
  }));

// --- Other schema shapes (without codecs) ---

const paymentSerializers = compile(allProviders, PaymentResponse, '/payments/1');
const treeSerializers = compile(allProviders, TreeNodeSchema, '/tree');

test('without codecs — discriminated union (Payment)', ({ bench }) =>
  compareSubjects(bench, paymentSerializers, validPaymentSuccess, (serialize, data) => {
    _result = serialize(data);
  }));

test('without codecs — recursive tree (3 levels deep)', ({ bench }) =>
  compareSubjects(bench, treeSerializers, validTreeData, (serialize, data) => {
    _result = serialize(data);
  }));

// --- Large payload (array-heavy response) ---

// Guard: the fixture must be valid, or every row in the large-array group
// would silently bench the error path instead of serialization.
if (!OrderSchema.safeParse(validOrderDataLarge).success) {
  throw new Error('[bench] validOrderDataLarge does not satisfy OrderSchema');
}

const largeOrderSerializers = compile(allProviders, OrderSchema, '/orders/large');

test('without codecs — large array (Order, 1000 items)', ({ bench }) =>
  compareSubjects(bench, largeOrderSerializers, validOrderDataLarge, (serialize, data) => {
    _result = serialize(data);
  }));

// --- One-way transform in the response schema (lor-zod only — capability) ---
// All three competitors fail this schema (probe-verified 2026-07-06):
// fastify-type-provider-zod 7 and @fastify/type-provider-zod throw
// $ZodEncodeError at request time, fastify-zod-openapi at schema compile time.
// lor-zod's parse variant is omitted because after compile-time transform
// detection the auto compiler uses the identical captured safeParse path, and
// the fast variant rejects transform schemas at route registration.

const transformSerializers = compile(
  { 'fastify-lor-zod': lorZodSerializer },
  UserResponseWithTransform,
  '/users/42/display',
);

test('transforms — one-way transform in response (lor-zod only — capability)', ({ bench }) =>
  compareSubjects(
    bench,
    transformSerializers,
    validUserResponseDataWithTransform,
    (serialize, data) => {
      _result = serialize(data);
    },
  ));
