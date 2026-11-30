import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../auth/cliente';
import { mensagemDeErro } from '../../auth/links';

export const BOTAO =
  'w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 disabled:bg-blue-300 text-white font-semibold rounded-lg transition-colors';
export const ENTRADA =
  'mt-1 w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600';
export const ROTULO = 'block text-sm font-medium text-slate-700';
export const ELO = 'font-medium text-blue-800 underline';

/** Mesmo visual da tela de login, para as telas de acesso. */
export function Moldura({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <Link to="/login" className="flex flex-col items-center mb-6">
          <span className="inline-flex items-center justify-center w-16 h-16 bg-blue-950 border-2 border-yellow-400 rounded-2xl mb-3 p-2">
            <img src="/logos/logo-mark.png" alt="VerticalParts" className="w-10 h-10 object-contain" />
          </span>
          <span className="text-xl font-bold text-slate-900">automacao.vpsistema.com</span>
        </Link>
        <div className="bg-white rounded-xl shadow-md p-6 sm:p-8 border border-slate-200 space-y-4 break-words">
          <h1 className="text-xl font-semibold text-slate-800">{titulo}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Erro({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
      {texto}
    </p>
  );
}

type Cliente = NonNullable<typeof supabase>;

/** Envio de formulário: trava o botão e traduz o erro. */
export function useEnvio(
  acao: (c: Cliente, campos: Record<string, string>) => Promise<{ error: { message: string } | null }>,
  aoDarCerto: () => void | Promise<void>,
) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return setErro('O acesso ainda não está configurado.');
    const campos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setEnviando(true);
    setErro('');
    try {
      const { error } = await acao(supabase, campos);
      if (error) setErro(mensagemDeErro(error.message));
      else await aoDarCerto();
    } catch {
      setErro('Sem conexão com o servidor. Tente novamente.');
    }
    setEnviando(false);
  }

  return { enviar, erro, enviando };
}
