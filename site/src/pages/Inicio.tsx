import { Link } from 'react-router'
import { useAuth } from '../auth'

export function Inicio() {
  const { sessao } = useAuth()
  return (
    <section className="capa">
      <h1>automacao.vpsistema.com</h1>
      <p>Dúvidas sobre o quadro de comando, para técnicos de campo, produção e clientes que compram os quadros VerticalParts.</p>
      <div className="acoes">
        {sessao ? (
          <Link className="botao" to="/assistente">Abrir</Link>
        ) : (
          <>
            <Link className="botao" to="/pedir-acesso">Pedir acesso</Link>
            <Link className="botao secundario" to="/entrar">Já tenho acesso</Link>
          </>
        )}
      </div>
      <p className="nota">
        Trabalho em elevador envolve risco de morte e deve ser feito por profissional habilitado. Este serviço não
        substitui os manuais dos fabricantes nem as normas técnicas.
      </p>
    </section>
  )
}
