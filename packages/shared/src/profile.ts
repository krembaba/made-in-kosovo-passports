/**
 * TAR Profiles (Registry README, "Data initialization"). Profiles are TARs themselves:
 *   1. the root asset schema (README JSON, unchanged)      -> rootTarId
 *   2. our Product Passport asset profile, @context [root] -> profileTarId
 *   3. every passport's "@context" is profileTarId
 * The Registry does not validate @context; it only stores it. Register both once per chain.
 */

/** README "root profile asset schema", unchanged. */
export const rootAssetSchema = {
  '@context': {
    '@version': 1.1,
    foaf: 'http://xmlns.com/foaf/0.1/',
    schema: 'http://schema.org/',
    skos: 'http://www.w3.org/2004/02/skos/core#',
    xsd: 'http://www.w3.org/2001/XMLSchema#',
    rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
    organization_key: {
      '@id': 'https://gateway.satp.ietf.org/asset_schema_org_key',
      '@context': {
        public_key: { '@id': 'https://gateway.satp.ietf.org/asset_schema_pub_key', '@type': 'schema:string' },
        issued: { '@id': 'https://gateway.satp.ietf.org/asset_schema_key_issued', '@type': 'schema:string' },
      },
    },
    qualities: { '@id': 'https://gateway.satp.ietf.org/asset_schema_qualities' },
  },
  '@id': 'https://gateway.satp.ietf.org/asset_schema/',
};

/** Product Passport asset profile, modelled on the README's DCAP profile. */
export function passportProfile(rootTarId: string) {
  const base = 'https://made-in-kosovo.example/passport/';
  return {
    '@context': [
      rootTarId,
      {
        '@version': 1.1,
        asset_schema: 'https://gateway.satp.ietf.org/asset_schema/',
        ProductPassport: `${base}ProductPassport`,
        passportId: { '@id': `${base}passportId`, '@type': 'schema:string' },
        product: { '@id': 'schema:Product' },
        batch: { '@id': `${base}batch` },
        producer: { '@id': 'schema:manufacturer' },
        composition: { '@id': `${base}composition`, '@container': '@list' },
        certificates: { '@id': `${base}certificates`, '@container': '@list' },
        issuedAt: { '@id': 'schema:dateCreated', '@type': 'xsd:dateTime' },
      },
    ],
    '@id': `${base}profile`,
    'schema:title': 'Asset Profile for Made in Kosovo Product Passports',
    'tar:qualities': {
      owner_transferability: 'non transferable',
      network_transferability: 'evm_compatible_network',
      jurisdiction: { ownerJurisdictionScope: { territory: 'Kosovo' } },
    },
  };
}
