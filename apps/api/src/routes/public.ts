import type { FastifyInstance } from 'fastify';
import type { PublicPassport } from '@mik/shared';
import type { PassportService } from '../passports.ts';

/**
 * Public routes. They return the registered JSON and the TAR id only, never a "verified" flag
 * or a checksum: the public page verifies against the chain itself (rule 2).
 */
export function publicRoutes(service: PassportService) {
  return async (app: FastifyInstance) => {
    app.get<{ Params: { id: string } }>(
      '/api/public/passports/:id',
      async (req): Promise<PublicPassport> => service.getPublicPassport(req.params.id),
    );
  };
}
