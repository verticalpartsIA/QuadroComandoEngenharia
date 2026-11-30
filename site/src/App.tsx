import type { ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router'
import logo from './assets/logo-white.png'
import { useAuth } from './auth'
import { redirecionar, type Area } from './lib/access'
import { supabase } from './lib/supabase'
import { Admin } from './pages/Admin'
import { Aguardando } from './pages/Area'
import { Assistente } from './pages/Assistente'
import { Confirmar } from './pages/Confirmar'
import { Entrar, NovaSenha, Recuperar } from './pages/Entrar'
import { Fichas } from './pages/Fichas'
import { Inicio } from './pages/Inicio'
import { PedirAcesso } from './pages/PedirAcesso'
import { Privacidade } from './pages/Privacidade'

function Protegida({ area, children }: { area: Area; children: ReactNode }) {
  const { carregando, sessao, cadastro, falha, recarregar } = useAuth()
  if (carregando) return <p role="status">Carregando…</p>
  if (falha)
    return (
      <div className="cartao">
        <p role="alert">Não foi possível consultar seu acesso.</p>
        <button onClick={recarregar}>Tentar novamente</button>
      </div>
    )
  const destino = redirecionar(area, !!sessao, cadastro)
  return destino ? <Navigate to={destino} replace /> : <>{children}</>
}

export function App() {
  const { sessao, cadastro, sair } = useAuth()
  const navegar = useNavigate()
  return (
    <>
      <header>
        <Link to="/" aria-label="Página inicial">
          <img src={logo} alt="VerticalParts" />
        </Link>
        <nav>
          {sessao ? (
            <>
              {cadastro?.status === 'aprovado' && cadastro.role === 'admin' && (
                <>
                  <Link to="/assistente">Dúvidas</Link>
                  <Link to="/admin">Pedidos</Link>
                  <Link to="/fichas">Fichas</Link>
                </>
              )}
              <button
                className="link"
                onClick={async () => {
                  await sair()
                  navegar('/')
                }}
              >
                Sair
              </button>
            </>
          ) : (
            <Link to="/entrar">Entrar</Link>
          )}
        </nav>
      </header>
      <main>
        {!supabase && (
          <p className="aviso" role="alert">
            Site em configuração: o acesso ainda não está disponível.
          </p>
        )}
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/pedir-acesso" element={<PedirAcesso />} />
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/recuperar-senha" element={<Recuperar />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
          <Route path="/confirmar" element={<Confirmar />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/aguardando" element={<Protegida area="aguardando"><Aguardando /></Protegida>} />
          <Route path="/assistente" element={<Protegida area="assistente"><Assistente /></Protegida>} />
          <Route path="/admin" element={<Protegida area="admin"><Admin /></Protegida>} />
          <Route path="/fichas" element={<Protegida area="admin"><Fichas /></Protegida>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer>
        VerticalParts · <Link to="/privacidade">Privacidade</Link>
      </footer>
    </>
  )
}
