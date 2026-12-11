import type { FastifyInstance, FastifyReply } from 'fastify';
import type { z } from 'zod';
import {
  addVersionRequestSchema,
  createPassportRequestSchema,
  type AddVersionResponse,
  type ApiError,
  type CreatePassportResponse,
  type PassportDetail,
  type PassportSummary,
  type Producer,
} from '@mik/shared';
import { passports, producers } from '../mock.ts';

/** Validates with zod; on failure sends 400 and returns undefined. */
function parseBody<S extends z.ZodType>(schema: S, body: unknown, reply: FastifyReply): z.infer<S> | undefined {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const error: ApiError = { error: 'Invalid request body', detail: result.error.message };
  void reply.code(400).send(error);
  return undefined;
}

function notFound(reply: FastifyReply, what: string) {
  const error: ApiError = { error: `${what} not found` };
  return reply.code(404).send(error);
}

function summary({ versions: _versions, ...rest }: PassportDetail): PassportSummary {
  return rest;
}

export async function producerRoutes(app: FastifyInstance) {
  app.get('/api/producers', async (): Promise<Producer[]> => producers);

  app.get<{ Querystring: { producerId?: string } }>('/api/passports', async (req): Promise<PassportSummary[]> => {
    const { producerId } = req.query;
    return passports.filter((p) => !producerId || p.producerId === producerId).map(summary);
  });

  app.get<{ Params: { id: string } }>('/api/passports/:id', async (req, reply) => {
    const passport = passports.find((p) => p.id === req.params.id);
    if (!passport) return notFound(reply, 'Passport');
    return passport satisfies PassportDetail;
  });

  // MOCK: step 3 builds the full record, registers it through the queue, and stores the exact JCS body.
  app.post('/api/passports', async (req, reply) => {
    const body = parseBody(createPassportRequestSchema, req.body, reply);
    if (!body) return;
    if (!producers.some((p) => p.id === body.producerId)) return notFound(reply, 'Producer');
    const first = passports[0]!;
    const response: CreatePassportResponse = { id: first.id, tarId: first.tarId, version: 1 };
    return reply.code(201).send(response);
  });

  // MOCK: step 3 PUTs the full record to the Registry and checks totalVersions() on-chain before saving.
  app.post<{ Params: { id: string } }>('/api/passports/:id/versions', async (req, reply) => {
    const passport = passports.find((p) => p.id === req.params.id);
    if (!passport) return notFound(reply, 'Passport');
    const body = parseBody(addVersionRequestSchema, req.body, reply);
    if (!body) return;
    const response: AddVersionResponse = { version: passport.currentVersion + 1 };
    return reply.code(201).send(response);
  });
}
