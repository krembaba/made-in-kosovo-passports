import type { FastifyInstance } from 'fastify';
import type { ApiError, PublicPassport } from '@mik/shared';
import { passports, toPublic } from '../mock.ts';

/**
 * Public routes. They return the registered JSON and the TAR id only, never a "verified" flag
 * or a checksum: the public page verifies against the chain itself (rule 2).
 */
export async function publicRoutes(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>('/api/public/passports/:id', async (req, reply) => {
    const passport = passports.find((p) => p.id === req.params.id);
    if (!passport) {
      const error: ApiError = { error: 'Passport not found' };
      return reply.code(404).send(error);
    }
    return toPublic(passport) satisfies PublicPassport;
  });
}
