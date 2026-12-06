import Link from 'next/link';
import { formatarData, respostaSaudeSchema } from '@erp/shared';

export const dynamic = 'force-dynamic';

async function verificarApi(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
  try {
    const resposta = await fetch(`${url}/saude`, { cache: 'no-store' });
    if (!resposta.ok) return false;
    return respostaSaudeSchema.safeParse(await resposta.json()).success;
  } catch {
    return false;
  }
}

export default async function Inicio() {
  const apiOk = await verificarApi();

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-bold">ERP Restaurante</h1>
      <p className="text-slate-600">Hoje é {formatarData(new Date())}.</p>
      <div
        className={`rounded-lg border p-4 font-medium ${
          apiOk ? 'border-green-300 bg-green-50 text-green-800' : 'border-red-300 bg-red-50 text-red-800'
        }`}
      >
        {apiOk ? 'API ok: o servidor está respondendo.' : 'API fora do ar: rode "pnpm dev" na raiz do projeto.'}
      </div>
      <Link href="/login" className="rounded-lg bg-marca-600 py-3 text-center font-semibold text-white">
        Entrar
      </Link>
    </main>
  );
}
