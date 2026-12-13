import type { Producer } from '@mik/shared';

/**
 * Demo producers (no auth in the PoC: the UI picks one). Upserted into the DB at API startup.
 * Fictional names; public contact only, never private phone numbers.
 */
export const demoProducers: Producer[] = [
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
    id: 'vera-rahoveci',
    name: 'Vera Rahoveci',
    village: 'Rahovec',
    municipality: 'Rahovec',
    productTypes: ['wine', 'rakia'],
    instagram: '@vera.rahoveci',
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
