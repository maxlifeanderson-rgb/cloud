import { z } from 'zod';

export const respostaSaudeSchema = z.object({
  status: z.literal('ok'),
  servico: z.string(),
  horario: z.string(),
});
export type RespostaSaude = z.infer<typeof respostaSaudeSchema>;
