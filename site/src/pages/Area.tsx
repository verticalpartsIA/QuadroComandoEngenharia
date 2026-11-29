import { useAuth } from '../auth'
import { NOME_PERFIL } from '../lib/access'

export function Aguardando() {
  const { cadastro, recarregar } = useAuth()
  const texto = {
    recusado: 'Seu pedido de acesso não foi aprovado.',
    suspenso: 'Seu acesso está suspenso.',
    pendente: 'Seu pedido está aguardando aprovação.',
    aprovado: '',
  }[cadastro?.status ?? 'pendente']
  return (
    <div className="cartao">
      <h1>Acesso</h1>
      <p>{texto}</p>
      <p>Em caso de dúvida, fale com a VerticalParts.</p>
      <button onClick={recarregar}>Verificar novamente</button>
    </div>
  )
}

export function Assistente() {
  const { cadastro } = useAuth()
  return (
    <div className="cartao">
      <h1>Olá, {cadastro?.full_name}</h1>
      <p>Seu acesso está liberado como <strong>{cadastro?.role && NOME_PERFIL[cadastro.role]}</strong>.</p>
      <p className="aviso">
        O assistente de dúvidas está em preparação e ainda não responde perguntas. Não use este site para orientar um
        serviço. Consulte os manuais e o responsável técnico.
      </p>
    </div>
  )
}
