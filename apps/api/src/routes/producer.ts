import type { FastifyInstance } from 'fastify';
import {
  addVersionRequestSchema,
  createPassportRequestSchema,
  type AddVersionResponse,
  type CreatePassportResponse,
  type PassportDetail,
  type PassportSummary,
  type Producer,
} from '@mik/shared';
import { parseBody } from './validate.ts';
import type { PassportService } from '../passports.ts';

/** Producer side. No auth in the PoC: the UI picks a demo producer. */
export function producerRoutes(service: PassportService) {
  return async (app: FastifyInstance) => {
    app.get('/api/producers', async (): Promise<Producer[]> => service.listProducers());

    app.get<{ Querystring: { producerId?: string } }>(
      '/api/passports',
      async (req): Promise<PassportSummary[]> => service.listPassports(req.query.producerId || undefined),
    );

    app.get<{ Params: { id: string } }>(
      '/api/passports/:id',
      async (req): Promise<PassportDetail> => service.getPassport(req.params.id),
    );

    // Registers TAR version 1. Takes ~5 s locally (the Registry deploys a contract) and waits its turn in the queue.
    app.post('/api/passports', async (req, reply) => {
      const body = parseBody(createPassportRequestSchema, req.body);
      const response: CreatePassportResponse = await service.createPassport(body);
      return reply.code(201).send(response);
    });

    // PUTs the full record to the Registry as the next version, confirmed on-chain before it is saved.
    app.post<{ Params: { id: string } }>('/api/passports/:id/versions', async (req, reply) => {
      const body = parseBody(addVersionRequestSchema, req.body);
      const response: AddVersionResponse = await service.addVersion(req.params.id, body);
      return reply.code(201).send(response);
    });
  };
}
