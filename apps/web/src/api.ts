import type {
  AddVersionRequest,
  AddVersionResponse,
  ApiError,
  CreatePassportRequest,
  CreatePassportResponse,
  PassportDetail,
  PassportSummary,
  Producer,
  PublicPassport,
} from '@mik/shared';

/** Same-origin: Vite proxies /api to the Fastify API. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) },
  });
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const err = body as ApiError | undefined;
    throw new Error(err?.detail ? `${err.error}: ${err.detail}` : (err?.error ?? `HTTP ${res.status}`));
  }
  return body as T;
}

export const api = {
  producers: () => request<Producer[]>('/api/producers'),
  passports: (producerId?: string) =>
    request<PassportSummary[]>(`/api/passports${producerId ? `?producerId=${encodeURIComponent(producerId)}` : ''}`),
  passport: (id: string) => request<PassportDetail>(`/api/passports/${encodeURIComponent(id)}`),
  createPassport: (body: CreatePassportRequest) =>
    request<CreatePassportResponse>('/api/passports', { method: 'POST', body: JSON.stringify(body) }),
  addVersion: (id: string, body: AddVersionRequest) =>
    request<AddVersionResponse>(`/api/passports/${encodeURIComponent(id)}/versions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  publicPassport: (id: string) => request<PublicPassport>(`/api/public/passports/${encodeURIComponent(id)}`),
};
