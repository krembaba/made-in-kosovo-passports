/**
 * Compellio Registry client (DCAP.Web). Shapes come from Swagger + the DCAP.Web source; see docs/registry-notes.md.
 *
 * Only call create/update from inside the SerialQueue (rule 3). `body` must be the JCS string
 * (`canonicalJson(record)`): the Registry hashes the raw body text, it does not canonicalise.
 */
import { UpstreamError } from './errors.ts';

/** 201 response of POST/PUT /api/v1/TAR (and GET). `receipt` and `_sdHashes` are not used. */
export interface TarResponse {
  id: string; // urn:tar:eip155.<chainId>:0x<address>
  version: number; // 1-based
  checksum: string; // 0x + UPPERCASE hex of sha256(raw body)
  data: unknown;
  receipt?: string;
}

export class RegistryClient {
  constructor(private readonly baseUrl: string) {}

  /** POST /api/v1/TAR: deploys a new TAR contract (~4 s locally). */
  async create(body: string): Promise<TarResponse> {
    try {
      return await this.send('POST', '/api/v1/TAR', body);
    } catch (err) {
      // Testnet: the Registry reads the deployment receipt once after a fixed 4 s and gives up if the
      // block isn't mined yet. Retry once. Worst case the first attempt leaves an unused contract behind.
      if (err instanceof UpstreamError && err.message.includes('Contract deployment failed')) {
        return this.send('POST', '/api/v1/TAR', body);
      }
      throw err;
    }
  }

  /**
   * PUT /api/v1/TAR/{id}: the full record as a new version. Returns 201 even when the on-chain
   * `push` failed, so the caller must confirm the new checksum on-chain before trusting it.
   */
  update(tarId: string, body: string): Promise<TarResponse> {
    return this.send('PUT', `/api/v1/TAR/${encodeURIComponent(tarId)}`, body);
  }

  private async send(method: 'POST' | 'PUT', path: string, body: string): Promise<TarResponse> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      throw new UpstreamError('registry', `Registry unreachable at ${this.baseUrl} (${(err as Error).message})`);
    }
    const text = await res.text();
    if (res.status !== 201) {
      throw new UpstreamError('registry', `${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
    }
    const tar = JSON.parse(text) as TarResponse;
    if (typeof tar.id !== 'string' || typeof tar.version !== 'number' || typeof tar.checksum !== 'string') {
      throw new UpstreamError('registry', `Unexpected Registry response: ${text.slice(0, 300)}`);
    }
    return tar;
  }
}
