import { AVISO } from '../api/indisponivel';

export default function AvisoIndisponivel({ detalhe }: { detalhe: string }) {
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-800">
      <p className="font-semibold">{AVISO}</p>
      <p className="text-sm mt-1">{detalhe}</p>
    </div>
  );
}
