import { useState, type ChangeEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase } from '../../auth/cliente'
import { useAuthStore } from '../../store/authStore'
import { enviarPeca, fotoDePecaAceita, publicarPeca, salvarPonto, tirarDoAr } from '../../lib/quadro/dados.ts'
import { bornesSemPonto, escolhaDepoisDeGravar, podePublicarFoto } from '../../lib/quadro/pontos.ts'
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Carregando, ErroDeLeitura, useLeitura } from './Guarda'
import FotoPeca, { rotuloDoPonto } from './FotoPeca'

const medir = (arquivo: File) =>
  createImageBitmap(arquivo).then((img) => ({ largura: img.width, altura: img.height }))

/** Só o administrador: envia a foto de um componente, marca onde está cada borne e publica. */
export default function FotoEditor() {
  const admin = useAuthStore((s) => s.role) === 'admin'
  const { componente: parametro } = useParams()
  const [versao, setVersao] = useState(0)
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [fotoAberta, setFotoAberta] = useState<string | null>(null)
  // pausado: abrir o seletor de arquivo dispara foco, e reler no meio apagaria a escolha. Relê após cada ação.
  const leitura = useLeitura(`foto:${parametro}:${versao}`, admin, true)

  if (!admin) return <Navigate to="/producao" replace />
  const moldura = (conteudo: React.ReactNode) => (
    <div className="p-4 max-w-3xl mx-auto w-full space-y-4 break-words">
      <Link to="/producao" className="text-sm font-medium text-blue-800 underline">← Níveis</Link>
      {aviso && (
        <p role="alert" className={`p-3 rounded-lg border ${aviso.erro ? 'bg-red-50 border-red-300 text-red-800' : 'bg-green-50 border-green-300 text-green-900'}`}>
          {aviso.texto}
        </p>
      )}
      {conteudo}
    </div>
  )
  if (!leitura) return moldura(<Carregando />)
  if (leitura.q === 'erro') return moldura(<ErroDeLeitura tentar={() => setVersao((v) => v + 1)} />)

  const quadro = leitura.q
  const componente = quadro.componentes.find((c) => String(c.id) === parametro)
  if (!componente) return moldura(<p>Componente não encontrado.</p>)
  const bornes = quadro.bornes.filter((b) => b.componente_id === componente.id).sort((a, b) => a.par - b.par || a.lado - b.lado)
  const peca = quadro.pecas.find((p) => p.componente_id === componente.id) ?? null
  const marcados = new Set(quadro.pontos.filter((p) => p.peca_id === peca?.id).map((p) => p.borne_id))
  // o técnico escolhe o borne tocando na foto: publicada, ela precisa ter um ponto em cada um
  const faltam = peca ? bornesSemPonto(bornes, quadro.pontos, peca.id) : bornes

  async function executar(acao: () => Promise<boolean>, certo: string) {
    if (ocupado) return false
    setOcupado(true)
    setAviso(null)
    const ok = await acao().catch(() => false)
    setAviso(ok ? { texto: certo, erro: false } : { texto: 'A alteração não foi aplicada.', erro: true })
    setOcupado(false)
    setVersao((v) => v + 1)
    return ok
  }

  async function escolherArquivo(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo || !supabase || !componente) return
    if (!fotoDePecaAceita(arquivo)) return setAviso({ texto: 'Use uma foto JPG, PNG ou WebP de até 10 MB.', erro: true })
    if (peca && !window.confirm('Trocar a foto apaga os pontos marcados e tira a foto do ar. Continuar?')) return
    await executar(
      async () => enviarPeca(supabase!, componente.id, peca?.id ?? null, arquivo, await medir(arquivo)),
      'Foto enviada. Agora marque os bornes.',
    )
  }

  function marcar(x: number, y: number) {
    if (!supabase || !peca || escolhido === null) return setAviso({ texto: 'Escolha primeiro o borne na lista.', erro: true })
    const gravado = escolhido
    const proximo = bornes.find((b) => b.id !== escolhido && !marcados.has(b.id))
    void executar(
      () => salvarPonto(supabase!, { peca_id: peca.id, borne_id: gravado, x, y }),
      'Ponto marcado.',
    ).then((ok) => ok && setEscolhido((atual) => escolhaDepoisDeGravar(atual, gravado, proximo?.id ?? null)))
  }

  const podePublicar = !!peca && podePublicarFoto({ peca, aberta: fotoAberta, total: bornes.length, faltam: faltam.length })

  function publicar() {
    if (!supabase || !peca || !podePublicar) return
    if (!window.confirm(`Conferiu que cada ponto está sobre o borne certo? A foto de ${componente!.codigo} passa a aparecer para o chão de fábrica.`))
      return
    void executar(() => publicarPeca(supabase!, peca.id, peca.arquivo), 'Foto publicada.')
  }

  return moldura(
    <>
      <h1 className="text-2xl font-bold text-slate-900">Foto da peça · {componente.codigo}</h1>
      <label className="block text-sm font-medium text-slate-700">
        {peca ? 'Trocar a foto' : 'Enviar a foto'}
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={ocupado} onChange={escolherArquivo} className="mt-1 block w-full text-sm" />
      </label>
      {peca && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold text-slate-800">
              {peca.publicada ? 'Publicada.' : 'Não publicada: só o administrador vê.'} {marcados.size} de {bornes.length} bornes marcados.
            </p>
            {peca.publicada && (
              <button
                type="button"
                className={`${BOTAO_SECUNDARIO} disabled:opacity-50`}
                disabled={ocupado}
                onClick={() =>
                  supabase &&
                  void executar(
                    () => tirarDoAr(supabase!, 'quadro_pecas', peca.id),
                    'Foto fora do ar. Os pontos continuam marcados.',
                  )
                }
              >
                Tirar do ar
              </button>
            )}
          </div>
          <p className="text-sm text-slate-600">1. Escolha o borne. 2. Toque na foto sobre ele. Use "Ampliar" para marcar com precisão.</p>
          <div role="group" aria-label="Borne a marcar" className="flex flex-wrap gap-2">
            {bornes.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={escolhido === b.id}
                onClick={() => setEscolhido(b.id)}
                className={`px-3 py-1.5 rounded-lg border-2 font-mono text-sm font-semibold ${
                  escolhido === b.id ? 'bg-yellow-400 border-yellow-500' : 'bg-white border-slate-300'
                }`}
              >
                {marcados.has(b.id) ? '✓ ' : ''}{rotuloDoPonto(b)}
              </button>
            ))}
          </div>
          <FotoPeca
            componente={componente}
            peca={peca}
            pontos={quadro.pontos}
            bornes={quadro.bornes}
            marcados={escolhido === null ? [] : [escolhido]}
            aoTocarFoto={marcar}
            aoAbrir={setFotoAberta}
          />
          {faltam.length > 0 && (
            <p className="text-sm font-medium text-red-700">
              Para publicar, falta marcar: {faltam.map(rotuloDoPonto).join(', ')}
            </p>
          )}
          <button
            type="button"
            className={`${BOTAO_PRINCIPAL} disabled:opacity-50`}
            disabled={ocupado || !podePublicar}
            onClick={publicar}
          >
            Publicar foto
          </button>
        </>
      )}
    </>,
  )
}
