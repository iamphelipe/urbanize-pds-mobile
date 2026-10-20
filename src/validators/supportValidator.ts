import { z } from 'zod';

const supportMessageSchema = z
  .string()
  .trim()
  .min(5, 'Escreva uma mensagem com pelo menos 5 caracteres.')
  .max(4000, 'A mensagem deve ter no máximo 4.000 caracteres.');

const platformSchema = z
  .object({
    scope: z.literal('PLATFORM'),
    category: z.enum([
      'ACCOUNT_ACCESS',
      'ACCOUNT_DATA',
      'TECHNICAL_ERROR',
      'OTHER',
    ]),
    serviceRequestId: z.undefined().optional(),
    message: supportMessageSchema,
  })
  .strict();

const municipalSchema = z
  .object({
    scope: z.literal('MUNICIPAL_SERVICE'),
    category: z.enum([
      'SERVICE_REQUEST_DELAY',
      'SERVICE_REQUEST_EXECUTION',
      'SERVICE_REQUEST_RESULT',
      'MUNICIPAL_GENERAL',
      'OTHER',
    ]),
    serviceRequestId: z.string().uuid().optional(),
    message: supportMessageSchema,
  })
  .strict()
  .superRefine((data, context) => {
    const requiresRequest =
      data.category === 'SERVICE_REQUEST_DELAY' ||
      data.category === 'SERVICE_REQUEST_EXECUTION' ||
      data.category === 'SERVICE_REQUEST_RESULT';

    if (requiresRequest && !data.serviceRequestId) {
      context.addIssue({
        code: 'custom',
        path: ['serviceRequestId'],
        message: 'Selecione a solicitação relacionada.',
      });
    }

    if (data.category === 'MUNICIPAL_GENERAL' && data.serviceRequestId) {
      context.addIssue({
        code: 'custom',
        path: ['serviceRequestId'],
        message: 'Este assunto não deve ser vinculado a uma solicitação.',
      });
    }
  });

export const createSupportTicketSchema = z.discriminatedUnion('scope', [
  platformSchema,
  municipalSchema,
]);

export const supportReplySchema = supportMessageSchema;
