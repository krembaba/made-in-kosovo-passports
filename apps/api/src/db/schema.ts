import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Category } from '@mik/shared';

export const producers = sqliteTable('producers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  village: text('village').notNull(),
  municipality: text('municipality').notNull(),
  productTypes: text('product_types', { mode: 'json' }).$type<Category[]>().notNull(),
  instagram: text('instagram'), // public contact only, never a private phone number
});

export const passports = sqliteTable('passports', {
  id: text('id').primaryKey(), // short, URL-safe, used in the QR link /p/<id>
  producerId: text('producer_id')
    .notNull()
    .references(() => producers.id),
  productName: text('product_name').notNull(),
  category: text('category').$type<Category>().notNull(),
  batchCode: text('batch_code').notNull(),
  tarId: text('tar_id').notNull().unique(),
  chainId: integer('chain_id').notNull(),
  contractAddress: text('contract_address').notNull(),
  currentVersion: integer('current_version').notNull(),
  createdAt: text('created_at').notNull(),
});

export const passportVersions = sqliteTable(
  'passport_versions',
  {
    passportId: text('passport_id')
      .notNull()
      .references(() => passports.id),
    version: integer('version').notNull(), // Registry version, 1-based (on-chain index = version - 1)
    /** The exact JCS string sent to the Registry. Never re-serialise it: the public page hashes it. */
    data: text('data').notNull(),
    registryChecksum: text('registry_checksum').notNull(), // normalised: lowercase 0x hex
    changeNote: text('change_note'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.passportId, t.version] })],
);

/**
 * The Product Passport asset profile (our TAR Profile) registered on each chain. Every passport's
 * "@context" points at it. Kept in the DB rather than in .env, so that resetting the chain (which
 * means deleting this DB too) can never leave a stale profile id behind.
 */
export const tarProfiles = sqliteTable('tar_profiles', {
  chainId: integer('chain_id').primaryKey(),
  rootTarId: text('root_tar_id').notNull(),
  profileTarId: text('profile_tar_id').notNull(),
  createdAt: text('created_at').notNull(),
});
