/**
 * Passport registration: every create and update goes through the Compellio Registry (rule 1),
 * one job at a time (rule 3), and is confirmed on-chain before it is stored.
 */
import { randomInt } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import {
  canonicalJson,
  checksumsEqual,
  normaliseChecksum,
  parseTarId,
  passportDataSchema,
  passportProfile,
  rootAssetSchema,
  type AddVersionRequest,
  type CreatePassportRequest,
  type PassportData,
  type PassportDetail,
  type PassportSummary,
  type PassportVersion,
  type Producer,
  type PublicPassport,
} from '@mik/shared';
import { sha256, stringToBytes, type Address, type Hex } from 'viem';
import type { ChainReader } from './chain.ts';
import { schema, type Db } from './db/index.ts';
import { BadRequestError, NotFoundError, UpstreamError } from './errors.ts';
import type { SerialQueue } from './queue.ts';
import type { RegistryClient } from './registry.ts';

const { passports, passportVersions, producers, tarProfiles } = schema;

interface Deps {
  db: Db;
  registry: RegistryClient;
  chain: ChainReader;
  queue: SerialQueue;
  chainId: number;
  profileTarIdOverride?: string;
}

interface Registered {
  tarId: string;
  contractAddress: Address;
  checksum: Hex; // normalised
}

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Short, URL-safe passport id for the QR link, e.g. mk-7f3k2. No 0/o/1/l/i to keep it readable. */
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
function randomPassportId(): string {
  let s = 'mk-';
  for (let i = 0; i < 5; i++) s += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  return s;
}

export function createPassportService(deps: Deps) {
  const { db, registry, chain, queue, chainId } = deps;

  // ---------- Registry + chain (call only from inside a queue job) ----------

  /** POST a JCS body and check the answer and the chain before trusting it. */
  async function registerNew(body: string): Promise<Registered> {
    const expected = sha256(stringToBytes(body)); // what the Registry hashes: the raw body
    const tar = await registry.create(body);
    const { chainId: tarChainId, contractAddress } = parseTarId(tar.id);
    if (tarChainId !== chainId) {
      throw new UpstreamError('registry', `The Registry wrote to chain ${tarChainId}, but CHAIN_ID is ${chainId}.`);
    }
    if (tar.version !== 1) throw new UpstreamError('registry', `New TAR has version ${tar.version}, expected 1.`);
    if (!checksumsEqual(tar.checksum, expected)) {
      throw new UpstreamError('registry', `Registry checksum ${tar.checksum} != sha256(body) ${expected}.`);
    }
    await chain.confirmVersion(contractAddress, 1, expected);
    return { tarId: tar.id, contractAddress, checksum: normaliseChecksum(tar.checksum) };
  }

  /** PUT a JCS body as `version` and confirm it on-chain (a failed on-chain push still returns 201). */
  async function registerUpdate(tarId: string, contractAddress: Address, version: number, body: string): Promise<Hex> {
    const expected = sha256(stringToBytes(body)); // what the Registry hashes: the raw body
    const tar = await registry.update(tarId, body);
    if (tar.id !== tarId) throw new UpstreamError('registry', `PUT returned TAR ${tar.id}, expected ${tarId}.`);
    if (tar.version !== version) {
      throw new UpstreamError('registry', `PUT returned version ${tar.version}, expected ${version}.`);
    }
    if (!checksumsEqual(tar.checksum, expected)) {
      throw new UpstreamError('registry', `Registry checksum ${tar.checksum} != sha256(body) ${expected}.`);
    }
    await chain.confirmVersion(contractAddress, version, expected);
    return normaliseChecksum(tar.checksum);
  }

  /** Our TAR Profile on this chain; registers root schema + profile the first time. Queue only. */
  async function ensureProfileInQueue(): Promise<string> {
    if (deps.profileTarIdOverride) return deps.profileTarIdOverride;
    const row = db.select().from(tarProfiles).where(eq(tarProfiles.chainId, chainId)).get();
    if (row) return row.profileTarId;
    const root = await registerNew(canonicalJson(rootAssetSchema));
    const profile = await registerNew(canonicalJson(passportProfile(root.tarId)));
    db.insert(tarProfiles)
      .values({ chainId, rootTarId: root.tarId, profileTarId: profile.tarId, createdAt: nowIso() })
      .run();
    return profile.tarId;
  }

  // ---------- reads ----------

  function toProducer(row: typeof producers.$inferSelect): Producer {
    return { ...row };
  }

  function toSummary(row: typeof passports.$inferSelect): PassportSummary {
    return { ...row };
  }

  /** Returns the stored JSON as-is: no zod parse, which would silently drop fields added by tampering. */
  function toVersion(row: typeof passportVersions.$inferSelect): PassportVersion {
    return {
      version: row.version,
      data: JSON.parse(row.data) as PassportData,
      changeNote: row.changeNote,
      createdAt: row.createdAt,
    };
  }

  function getPassportRow(id: string) {
    const row = db.select().from(passports).where(eq(passports.id, id)).get();
    if (!row) throw new NotFoundError('Passport');
    return row;
  }

  function versionsOf(id: string): PassportVersion[] {
    return db
      .select()
      .from(passportVersions)
      .where(eq(passportVersions.passportId, id))
      .orderBy(passportVersions.version)
      .all()
      .map(toVersion);
  }

  return {
    /** Registers the profile at startup so the first "New batch" in a demo isn't 3 deployments long. */
    ensureProfile: () => queue.run(ensureProfileInQueue),

    listProducers(): Producer[] {
      return db.select().from(producers).orderBy(producers.name).all().map(toProducer);
    },

    listPassports(producerId?: string): PassportSummary[] {
      return db
        .select()
        .from(passports)
        .where(producerId ? eq(passports.producerId, producerId) : undefined)
        .orderBy(desc(passports.createdAt))
        .all()
        .map(toSummary);
    },

    getPassport(id: string): PassportDetail {
      return { ...toSummary(getPassportRow(id)), versions: versionsOf(id) };
    },

    getPublicPassport(id: string): PublicPassport {
      const row = getPassportRow(id);
      return {
        id: row.id,
        tarId: row.tarId,
        chainId: row.chainId,
        contractAddress: row.contractAddress,
        versions: versionsOf(id),
      };
    },

    /** Builds the full record, registers it as TAR version 1 and stores the exact JCS body. */
    createPassport(input: CreatePassportRequest) {
      const producer = db.select().from(producers).where(eq(producers.id, input.producerId)).get();
      if (!producer) throw new NotFoundError('Producer');

      return queue.run(async () => {
        const profileTarId = await ensureProfileInQueue();
        let id = randomPassportId();
        while (db.select({ id: passports.id }).from(passports).where(eq(passports.id, id)).get()) id = randomPassportId();

        const description = input.product.description?.trim();
        const record: PassportData = passportDataSchema.parse({
          '@context': profileTarId,
          type: 'ProductPassport',
          passportId: id,
          product: { name: input.product.name, category: input.product.category, ...(description ? { description } : {}) },
          batch: input.batch,
          producer: {
            name: producer.name,
            village: producer.village,
            municipality: producer.municipality,
            country: 'XK',
            ...(producer.instagram ? { instagram: producer.instagram } : {}),
          },
          composition: input.composition,
          certificates: input.certificates,
          issuedAt: nowIso(),
        });
        const body = canonicalJson(record); // the exact bytes the Registry hashes, stored verbatim
        const tar = await registerNew(body);
        const createdAt = nowIso();

        db.transaction((tx) => {
          tx.insert(passports)
            .values({
              id,
              producerId: producer.id,
              productName: record.product.name,
              category: record.product.category,
              batchCode: record.batch.code,
              tarId: tar.tarId,
              chainId,
              contractAddress: tar.contractAddress,
              currentVersion: 1,
              createdAt,
            })
            .run();
          tx.insert(passportVersions)
            .values({ passportId: id, version: 1, data: body, registryChecksum: tar.checksum, changeNote: 'Created', createdAt })
            .run();
        });
        return { id, tarId: tar.tarId, version: 1 };
      });
    },

    /**
     * PUTs the full record as the next version. The server stamps `issuedAt`; `passportId` and
     * `@context` must stay the same.
     */
    addVersion(id: string, input: AddVersionRequest) {
      getPassportRow(id); // 404 before queueing

      return queue.run(async () => {
        const row = getPassportRow(id); // re-read inside the job: currentVersion may have moved
        const latest = db
          .select()
          .from(passportVersions)
          .where(and(eq(passportVersions.passportId, id), eq(passportVersions.version, row.currentVersion)))
          .get();
        if (!latest) throw new Error(`Passport ${id} has no version ${row.currentVersion}`);
        const latestData = JSON.parse(latest.data) as PassportData;
        if (input.data.passportId !== id) throw new BadRequestError(`data.passportId must be "${id}"`);
        if (input.data['@context'] !== latestData['@context']) {
          throw new BadRequestError('data["@context"] must stay the same as in the previous version');
        }

        const record: PassportData = { ...input.data, issuedAt: nowIso() };
        const body = canonicalJson(record);
        const version = row.currentVersion + 1;
        const checksum = await registerUpdate(row.tarId, row.contractAddress as Address, version, body);
        const createdAt = nowIso();

        db.transaction((tx) => {
          tx.insert(passportVersions)
            .values({ passportId: id, version, data: body, registryChecksum: checksum, changeNote: input.changeNote, createdAt })
            .run();
          tx.update(passports)
            .set({
              currentVersion: version,
              productName: record.product.name,
              category: record.product.category,
              batchCode: record.batch.code,
            })
            .where(eq(passports.id, id))
            .run();
        });
        return { version };
      });
    },
  };
}

export type PassportService = ReturnType<typeof createPassportService>;
