/**
 * API contract between apps/api and apps/web.
 * Shared by Dion and Shpat: change only by agreement.
 */
import { z } from 'zod';
import {
  categorySchema,
  certificateSchema,
  compositionItemSchema,
  passportDataSchema,
  type Category,
  type PassportData,
} from './passport.ts';

// ---------- Producer side (no auth in the PoC) ----------

/** GET /api/producers */
export interface Producer {
  id: string;
  name: string;
  village: string;
  municipality: string;
  productTypes: Category[];
  instagram: string | null; // public contact only, never a private phone number
}

/** POST /api/passports: the API adds @context, type, passportId, producer and issuedAt. */
export const createPassportRequestSchema = z.object({
  producerId: z.string().min(1),
  product: z.object({
    name: z.string().min(1),
    category: categorySchema,
    description: z.string().optional(),
  }),
  batch: passportDataSchema.shape.batch,
  composition: z.array(compositionItemSchema).min(1),
  certificates: z.array(certificateSchema),
});
export type CreatePassportRequest = z.infer<typeof createPassportRequestSchema>;

export interface CreatePassportResponse {
  id: string;
  tarId: string;
  version: number;
}

/** GET /api/passports?producerId= */
export interface PassportSummary {
  id: string;
  producerId: string;
  productName: string;
  category: Category;
  batchCode: string;
  tarId: string;
  chainId: number;
  contractAddress: string;
  currentVersion: number;
  createdAt: string;
}

export interface PassportVersion {
  version: number;
  data: PassportData;
  changeNote: string | null;
  createdAt: string;
}

/** GET /api/passports/:id */
export interface PassportDetail extends PassportSummary {
  versions: PassportVersion[];
}

/** POST /api/passports/:id/versions: the full record, not a diff. */
export const addVersionRequestSchema = z.object({
  data: passportDataSchema,
  changeNote: z.string().min(1),
});
export type AddVersionRequest = z.infer<typeof addVersionRequestSchema>;

export interface AddVersionResponse {
  version: number;
}

// ---------- Public ----------

/**
 * GET /api/public/passports/:id
 * Deliberately has no "verified" field and no checksum: the public page hashes `data`
 * itself and reads the checksum from the TAR contract through its own RPC.
 */
export interface PublicPassport {
  id: string;
  tarId: string;
  chainId: number;
  contractAddress: string;
  versions: PassportVersion[];
}

export interface ApiError {
  error: string;
  detail?: string;
}
