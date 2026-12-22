import { z } from 'zod';
import { CLIENT_STATUSES } from '@/lib/validation/clients';

/** Server-side re-check of rows sent by the import page (the RPC validates again in SQL). */
export const importRowRpcSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  website: z.string().max(500),
  industry: z.string().max(120),
  status: z.enum(CLIENT_STATUSES),
  renewal_date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  monthly_value_minor: z.number().int().min(0).max(1e14),
  contact_name: z.string().max(200),
  contact_email: z.string().max(320),
  contact_phone: z.string().max(50),
});
