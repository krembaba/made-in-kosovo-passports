import { z } from 'zod';
import { BadRequestError } from '../errors.ts';

/** Validates API input with zod; the error handler turns a failure into 400. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestError(`Invalid request body: ${z.prettifyError(result.error)}`);
  return result.data;
}
