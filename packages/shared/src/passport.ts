import { z } from 'zod';

export const categories = ['honey', 'ajvar', 'rakia', 'wine', 'filigree', 'other'] as const;
export const categorySchema = z.enum(categories);
export type Category = z.infer<typeof categorySchema>;

const isoDate = z.iso.date(); // YYYY-MM-DD

export const compositionItemSchema = z.object({
  name: z.string().min(1),
  share: z.string().min(1), // "100%": a string, so JCS never has to format a float
  origin: z.string().min(1),
});

export const certificateSchema = z.object({
  name: z.string().min(1),
  issuer: z.string().min(1),
  number: z.string().min(1),
  issuedOn: isoDate,
  validUntil: isoDate.optional(),
});

/**
 * The record registered as a TAR. Every update PUTs the full record, never a diff.
 * Draft: the @context is the TAR id of our Product Passport asset profile.
 */
export const passportDataSchema = z.object({
  '@context': z.string().min(1),
  type: z.literal('ProductPassport'),
  passportId: z.string().min(1),
  product: z.object({
    name: z.string().min(1),
    category: categorySchema,
    description: z.string().optional(),
  }),
  batch: z.object({
    code: z.string().min(1),
    productionDate: isoDate,
    quantity: z.number().int().positive(),
    unit: z.string().min(1),
  }),
  producer: z.object({
    name: z.string().min(1),
    village: z.string().min(1),
    municipality: z.string().min(1),
    country: z.literal('XK'),
    instagram: z.string().optional(),
  }),
  composition: z.array(compositionItemSchema),
  certificates: z.array(certificateSchema),
  issuedAt: z.iso.datetime(),
});

export type PassportData = z.infer<typeof passportDataSchema>;
export type CompositionItem = z.infer<typeof compositionItemSchema>;
export type Certificate = z.infer<typeof certificateSchema>;
