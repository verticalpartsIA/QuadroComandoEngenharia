import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { INITIAL_ASSETS } from '../data/qceKnowledgeBase';

export default function QRScanPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const scanner = new Html5Qrcode('qr-reader');
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          let assetId = decodedText.trim();
          const match = assetId.match(/\/assets\/([^/?#]+)/);
          if (match) assetId = match[1];

          scanner
            .stop()
            .catch(() => {})
            .finally(() => {
              if (mountedRef.current) navigate(`/assets/${assetId}`);
            });
        },
        () => {},
      )
      .then(() => {
        if (mountedRef.current) setScanning(true);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (mountedRef.current) setError(`Câmera não disponível neste dispositivo (${msg}). Use a seleção rápida abaixo.`);
      });

    return () => {
      mountedRef.current = false;
      scanner.stop().catch(() => {});
    };
  }, [navigate]);

  return (
    <div className="p-4 max-w-lg mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-2">
        Leitor QR Code — Porta do Quadro de Comando
      </h1>
      <p className="text-sm text-slate-500 mb-4">
        Aponte a câmera do celular ou tablet para a etiqueta QR Code do quadro (ex.: VPEL-701A) para abrir instantaneamente o dossiê, esquemas e assistente IA.
      </p>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">
          <p className="text-amber-800 text-xs">{error}</p>
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden border-2 border-blue-900 bg-slate-900 min-h-[240px]">
        <div id="qr-reader" className="w-full" />
        {!scanning && !error && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-white text-sm animate-pulse">Iniciando câmera…</div>
          </div>
        )}
      </div>

      {/* Simulador Rápido de Leitura QR para Desktop / Bancada */}
      <div className="mt-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <p className="text-xs font-bold uppercase text-slate-500 mb-2">
          Acesso Rápido por Etiqueta (Simulação de Leitura QR em Bancada)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {INITIAL_ASSETS.map((a) => (
            <Link
              key={a.asset_id}
              to={`/assets/${a.asset_id}`}
              className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs font-mono"
            >
              <span className="font-bold text-blue-950">{a.asset_id}</span>
              <span className="text-slate-500">Abrir Quadro →</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
