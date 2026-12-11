/** Something upstream (Registry or chain) failed or disagreed with us. Fastify sends `statusCode`. */
export class UpstreamError extends Error {
  readonly statusCode = 502;
  constructor(
    readonly source: 'registry' | 'chain',
    message: string,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export class NotFoundError extends Error {
  readonly statusCode = 404;
  constructor(what: string) {
    super(`${what} not found`);
    this.name = 'NotFoundError';
  }
}

export class BadRequestError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'BadRequestError';
  }
}
