import { validatorCompiler as fastifyOrgValidator } from '@fastify/type-provider-zod';
import { validatorCompiler as turkerValidator } from 'fastify-type-provider-zod';
import { validatorCompiler as samchungyValidator } from 'fastify-zod-openapi';
import { test } from 'vitest';
import { z } from 'zod';

import { validatorCompiler as lorZodValidator } from '../src/validator/validator.js';
import {
  CreateUserBody,
  compareSubjects,
  OrderSchema,
  PaymentResponse,
  TreeNodeSchema,
  validCreateUserData,
  validOrderData,
  validPaymentSuccess,
  validTreeData,
} from './schemas.js';

let _result: unknown;

const compile = (
  validators: Record<string, typeof lorZodValidator>,
  schema: unknown,
  httpPart: string,
) =>
  Object.fromEntries(
    Object.entries(validators).map(([name, v]) => [
      name,
      v({ schema, httpPart } as Parameters<typeof lorZodValidator>[0]),
    ]),
  );

const providers = {
  'fastify-lor-zod': lorZodValidator,
  'fastify-type-provider-zod': turkerValidator,
  '@fastify/type-provider-zod': fastifyOrgValidator,
  'fastify-zod-openapi': samchungyValidator,
};

// Pre-compile all validators
const userValidators = compile(providers, CreateUserBody, 'body');
const orderValidators = compile(providers, OrderSchema, 'body');
const paymentValidators = compile(providers, PaymentResponse, 'body');
const treeValidators = compile(providers, TreeNodeSchema, 'body');

test('validation — simple object (CreateUser)', ({ bench }) =>
  compareSubjects(bench, userValidators, validCreateUserData, (validate, data) => {
    _result = validate(data);
  }));

test('validation — deeply nested (Order, 10 items)', ({ bench }) =>
  compareSubjects(bench, orderValidators, validOrderData, (validate, data) => {
    _result = validate(data);
  }));

test('validation — discriminated union (Payment)', ({ bench }) =>
  compareSubjects(bench, paymentValidators, validPaymentSuccess, (validate, data) => {
    _result = validate(data);
  }));

test('validation — recursive tree (3 levels deep)', ({ bench }) =>
  compareSubjects(bench, treeValidators, validTreeData, (validate, data) => {
    _result = validate(data);
  }));

// --- Error-path scenarios (issue counts and shapes vary construction cost) ---

const invalidUserSingleIssue = { ...validCreateUserData, email: 'not-an-email' };

const invalidOrderManyIssues = {
  ...validOrderData,
  orderId: 123,
  items: validOrderData.items.map((item) => ({ ...item, quantity: 'many', unitPrice: 'free' })),
  status: 'teleported',
  totals: { ...validOrderData.totals, total: 'NaN' },
};

const invalidPaymentUnknownStatus = { ...validPaymentSuccess, status: 'exploded' };

test('validation error path — single issue (CreateUser)', ({ bench }) =>
  compareSubjects(bench, userValidators, invalidUserSingleIssue, (validate, data) => {
    _result = validate(data);
  }));

test('validation error path — many nested issues (Order)', ({ bench }) =>
  compareSubjects(bench, orderValidators, invalidOrderManyIssues, (validate, data) => {
    _result = validate(data);
  }));

test('validation error path — discriminated union (Payment)', ({ bench }) =>
  compareSubjects(bench, paymentValidators, invalidPaymentUnknownStatus, (validate, data) => {
    _result = validate(data);
  }));

// Single-value array querystring: fastify-lor-zod retries and succeeds (#151);
// competitors reject — this measures our retry overhead against their error path.
const coercionValidators = compile(
  providers,
  z.object({ tags: z.array(z.string()), ids: z.array(z.string()) }),
  'querystring',
);
const singleValueQuerystring = { tags: 'a', ids: 'b' };

test('validation — coercion retry (single-value array querystring)', ({ bench }) =>
  compareSubjects(bench, coercionValidators, singleValueQuerystring, (validate, data) => {
    _result = validate(data);
  }));

// --- Headers and params (lor-zod routes these through the #151 coercion
// wrapper on the success path — a real-world cost the competitors do not pay
// because they do not offer single-value array coercion) ---

const headerValidators = compile(
  providers,
  z.object({ 'x-api-key': z.string().min(1), 'x-request-id': z.string().optional() }).loose(),
  'headers',
);
const realisticHeaderBag = {
  'x-api-key': 'bench-key',
  'x-request-id': 'req-42',
  host: 'localhost:3000',
  'user-agent': 'bench/1.0',
  accept: '*/*',
  'content-type': 'application/json',
  'content-length': '128',
  connection: 'keep-alive',
};

test('validation — headers (loose object, realistic header bag)', ({ bench }) =>
  compareSubjects(bench, headerValidators, realisticHeaderBag, (validate, data) => {
    _result = validate(data);
  }));

const paramValidators = compile(
  providers,
  z.object({ id: z.coerce.number().int(), slug: z.string() }),
  'params',
);
const stringParams = { id: '42', slug: 'user-profile' };

test('validation — params (string coercion)', ({ bench }) =>
  compareSubjects(bench, paramValidators, stringParams, (validate, data) => {
    _result = validate(data);
  }));
