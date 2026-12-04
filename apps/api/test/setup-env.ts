import { config } from 'dotenv';
import { resolve } from 'node:path';

// Testes usam o .env da raiz (no CI as variáveis já vêm definidas).
config({ path: resolve(__dirname, '../../../.env'), quiet: true });
