import { useAuth } from '../auth'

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
