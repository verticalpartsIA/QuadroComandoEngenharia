/**
 * Sem o servidor, a plataforma não inventa resposta, laudo, relatório nem registro: avisa que está indisponível.
 */
export const AVISO = 'Indisponível sem o servidor.';

export class ServidorIndisponivel extends Error {
  constructor() {
    super(AVISO);
    this.name = 'ServidorIndisponivel';
  }
}

// Recusas que o próprio servidor explica (dado inválido ou conflito) seguem para a tela.
const RECUSAS = [400, 409, 422];

/** Faz a chamada e devolve só o que veio de fato do servidor. */
export async function doServidor<T>(chamada: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await chamada()).data;
  } catch (erro) {
    const status = (erro as { response?: { status?: number } })?.response?.status;
    if (status && RECUSAS.includes(status)) throw erro;
    throw new ServidorIndisponivel();
  }
}
