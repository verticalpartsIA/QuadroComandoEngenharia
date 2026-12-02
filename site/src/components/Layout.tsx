import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { PAPEIS_PRODUCAO } from '../pages/producao/Guarda';
import { podeSair } from '../pages/conexoes/useSalvamento';

export default function Layout() {
  const logout = useAuthStore((s) => s.logout);
  const role = useAuthStore((s) => s.role);
  const navigate = useNavigate();
  const location = useLocation();

  async function handleLogout() {
    if (!(await podeSair())) return;
    logout();
    navigate('/login');
  }

  const navItems = [
    { to: '/assets', label: 'Quadros / Ativos' },
    { to: '/assistente', label: 'Dúvidas' },
    { to: '/diagnostico', label: 'Diagnóstico & BOM NICE3000' },
    { to: '/configurador', label: 'Configurador & Fiação QDC' },
    ...(role && PAPEIS_PRODUCAO.includes(role)
      ? [
          { to: '/producao', label: 'Produção' },
          { to: '/conexoes', label: 'Conexões' },
        ]
      : []),
    { to: '/qr-scan', label: 'QR Scan' },
    { to: '/reports', label: 'Relatórios' },
    ...(role === 'admin'
      ? [
          { to: '/pedidos', label: 'Pedidos' },
          { to: '/fichas', label: 'Fichas' },
          { to: '/producao/conferencia', label: 'Conferência' },
        ]
      : []),
  ];
  // O item mais específico ganha: em /producao/conferencia só "Conferência" fica marcado.
  const ativo = (to: string) =>
    location.pathname.startsWith(to) &&
    !navItems.some((o) => o.to !== to && o.to.startsWith(to) && location.pathname.startsWith(o.to));

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Navigation Bar (estilo IMIP com identidade VerticalParts) */}
      <nav className="bg-blue-950 text-white shadow-lg border-b-2 border-yellow-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between min-h-16 py-2 gap-2">
            {/* Brand */}
            <Link to="/assets" className="flex items-center gap-2.5">
              <img
                src="/logos/logo-mark.png"
                alt="VerticalParts"
                className="w-8 h-8 rounded bg-white/10 p-0.5 object-contain"
              />
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-lg font-bold tracking-wide text-yellow-400">automacao.vpsistema.com</span>
                  <span className="text-xs font-mono bg-blue-900 text-blue-200 px-2 py-0.5 rounded">
                    NICE3000new · Rev. 12
                  </span>
                  <span
                    title="Banco de Dados Oficial Supabase: https://udztutvvmnnvfqklucya.supabase.co"
                    className="hidden sm:inline-block text-[11px] font-mono bg-emerald-900/70 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded"
                  >
                    DB: udztutvvmnnvfqklucya.supabase.co
                  </span>
                </div>
                <span className="hidden md:block text-blue-200 text-xs font-medium">
                  VerticalParts — Plataforma de Inteligência & Engenharia de Quadros de Comando
                </span>
              </div>
            </Link>

            {/* Nav Links */}
            <div className="flex flex-wrap items-center gap-1 sm:gap-2">
              {navItems.map((item) => {
                const isActive = ativo(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-yellow-400 text-slate-950 font-semibold'
                        : 'text-blue-100 hover:text-white hover:bg-blue-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <button
                onClick={handleLogout}
                className="ml-1 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium bg-blue-800 hover:bg-blue-700 text-white transition-colors"
              >
                Sair
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Page Content */}
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
