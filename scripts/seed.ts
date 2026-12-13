/**
 * Demo data: registers a few real batch passports through our API, so every TAR goes through the
 * API's single Registry queue (rule 3) exactly like a producer's click would.
 *
 *   pnpm dev      # in one terminal (API + web)
 *   pnpm seed     # in another; safe to run again, existing batches are skipped
 *
 * Producers are fictional and upserted by the API at startup. Certificates are marked "(demo)".
 */
import type {
  AddVersionRequest,
  CreatePassportRequest,
  CreatePassportResponse,
  PassportDetail,
  PassportSummary,
} from '@mik/shared';

const API = process.env.SEED_API_URL ?? `http://localhost:${process.env.API_PORT ?? 3000}`;
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:5173').replace(/\/+$/, '');

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  return JSON.parse(text) as T;
}

interface DemoBatch {
  create: CreatePassportRequest;
  /** Optional second version, to show history on the public page. */
  update?: { changeNote: string; certificate: PassportDetail['versions'][number]['data']['certificates'][number] };
}

const batches: DemoBatch[] = [
  {
    create: {
      producerId: 'bletaria-gashi',
      product: { name: 'Mjaltë bliri', category: 'honey', description: 'Linden honey from the Drenica hills' },
      batch: { code: '2026-09-A', productionDate: '2026-09-14', quantity: 120, unit: 'jar 450 g' },
      composition: [{ name: 'Linden honey', share: '100%', origin: 'Llapushnik, Drenas' }],
      certificates: [],
    },
    update: {
      changeNote: 'Food safety certificate added',
      certificate: {
        name: 'Food safety inspection',
        issuer: 'Food and Veterinary Agency (demo)',
        number: 'DEMO-2026-0142',
        issuedOn: '2026-06-01',
        validUntil: '2027-06-01',
      },
    },
  },
  {
    create: {
      producerId: 'ajvar-nena',
      product: { name: 'Ajvar i pjekur', category: 'ajvar', description: 'Roasted red pepper ajvar, made by hand' },
      batch: { code: '2026-10-03', productionDate: '2026-10-03', quantity: 80, unit: 'jar 580 g' },
      composition: [
        { name: 'Roasted red peppers', share: '85%', origin: 'Zhur, Prizren' },
        { name: 'Eggplant', share: '10%', origin: 'Zhur, Prizren' },
        { name: 'Sunflower oil, salt, vinegar', share: '5%', origin: 'Kosovo' },
      ],
      certificates: [],
    },
  },
  {
    create: {
      producerId: 'vera-rahoveci',
      product: { name: 'Vranac 2025', category: 'wine', description: 'Dry red wine' },
      batch: { code: 'VR-2025-2', productionDate: '2026-04-20', quantity: 600, unit: 'bottle 0.75 l' },
      composition: [{ name: 'Vranac grapes', share: '100%', origin: 'Rahovec' }],
      certificates: [
        {
          name: 'Wine origin certificate',
          issuer: 'Wine Institute (demo)',
          number: 'DEMO-VR-0007',
          issuedOn: '2026-05-02',
        },
      ],
    },
  },
  {
    create: {
      producerId: 'filigran-berisha',
      product: { name: 'Vathë filigrani', category: 'filigree', description: 'Silver filigree earrings' },
      batch: { code: 'FB-26-11', productionDate: '2026-11-08', quantity: 12, unit: 'pair' },
      composition: [{ name: 'Silver 925', share: '100%', origin: 'Gjakovë workshop' }],
      certificates: [],
    },
  },
];

async function main() {
  try {
    await call('GET', '/api/health');
  } catch {
    throw new Error(`API not reachable at ${API}. Start it first with \`pnpm dev\`.`);
  }

  for (const { create, update } of batches) {
    const label = `${create.product.name} · ${create.batch.code}`;
    const existing = (await call<PassportSummary[]>('GET', `/api/passports?producerId=${create.producerId}`)).find(
      (p) => p.batchCode === create.batch.code,
    );
    if (existing) {
      console.log(`  skip  ${label} (already ${existing.id}, v${existing.currentVersion})`);
      continue;
    }

    const created = await call<CreatePassportResponse>('POST', '/api/passports', create);
    console.log(`  v1    ${label} -> ${created.id}  ${created.tarId}`);

    if (update) {
      const detail = await call<PassportDetail>('GET', `/api/passports/${created.id}`);
      const latest = detail.versions.at(-1)!.data;
      const body: AddVersionRequest = {
        data: { ...latest, certificates: [...latest.certificates, update.certificate] },
        changeNote: update.changeNote,
      };
      const { version } = await call<{ version: number }>('POST', `/api/passports/${created.id}/versions`, body);
      console.log(`  v${version}    ${label}: ${update.changeNote}`);
    }
    console.log(`        ${PUBLIC_BASE_URL}/p/${created.id}`);
  }
}

main().catch((err) => {
  console.error(`\nSeed failed: ${(err as Error).message}`);
  process.exitCode = 1;
});
