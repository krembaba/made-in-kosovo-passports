/**
 * MOCK data for the skeleton (build order step 2) so apps/web can be built against the contract.
 * Replaced by the Registry client + SQLite in step 3. Nothing here is registered anywhere.
 */
import type { PassportData, PassportDetail, Producer, PublicPassport } from '@mik/shared';

export const MOCK_PROFILE_TAR_ID = 'urn:tar:eip155.31337:0x0000000000000000000000000000000000000001';

export const producers: Producer[] = [
  {
    id: 'bletaria-gashi',
    name: 'Bletaria Gashi',
    village: 'Llapushnik',
    municipality: 'Drenas',
    productTypes: ['honey'],
    instagram: '@bletaria.gashi',
  },
  {
    id: 'ajvar-nena',
    name: 'Ajvari i Nënës',
    village: 'Zhur',
    municipality: 'Prizren',
    productTypes: ['ajvar'],
    instagram: '@ajvarinenes',
  },
  {
    id: 'filigran-berisha',
    name: 'Filigran Berisha',
    village: 'Gjakovë',
    municipality: 'Gjakovë',
    productTypes: ['filigree'],
    instagram: null,
  },
];

const honeyV1: PassportData = {
  '@context': MOCK_PROFILE_TAR_ID,
  type: 'ProductPassport',
  passportId: 'mk-7f3k2',
  product: { name: 'Mjaltë bliri', category: 'honey', description: 'Linden honey' },
  batch: { code: '2026-09-A', productionDate: '2026-09-14', quantity: 120, unit: 'jar 450 g' },
  producer: {
    name: 'Bletaria Gashi',
    village: 'Llapushnik',
    municipality: 'Drenas',
    country: 'XK',
    instagram: '@bletaria.gashi',
  },
  composition: [{ name: 'Linden honey', share: '100%', origin: 'Llapushnik, Drenas' }],
  certificates: [],
  issuedAt: '2026-12-12T10:00:00Z',
};

const honeyV2: PassportData = {
  ...honeyV1,
  certificates: [
    { name: 'Food safety certificate', issuer: 'Example issuer', number: 'MOCK-0001', issuedOn: '2026-06-01', validUntil: '2027-06-01' },
  ],
  issuedAt: '2026-12-12T11:00:00Z',
};

export const passports: PassportDetail[] = [
  {
    id: 'mk-7f3k2',
    producerId: 'bletaria-gashi',
    productName: 'Mjaltë bliri',
    category: 'honey',
    batchCode: '2026-09-A',
    tarId: 'urn:tar:eip155.31337:0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0',
    chainId: 31337,
    contractAddress: '0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0',
    currentVersion: 2,
    createdAt: '2026-12-12T10:00:00Z',
    versions: [
      { version: 1, data: honeyV1, changeNote: 'Created', createdAt: '2026-12-12T10:00:00Z' },
      { version: 2, data: honeyV2, changeNote: 'Certificate added', createdAt: '2026-12-12T11:00:00Z' },
    ],
  },
];

export function toPublic(p: PassportDetail): PublicPassport {
  return {
    id: p.id,
    tarId: p.tarId,
    chainId: p.chainId,
    contractAddress: p.contractAddress,
    versions: p.versions,
  };
}
