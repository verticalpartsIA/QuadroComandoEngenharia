import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await login(email, password);
      navigate('/assets');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-950 border-2 border-yellow-400 rounded-2xl mb-4 p-2">
            <img src="/logos/logo-mark.png" alt="VerticalParts" className="w-10 h-10 object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">automacao.vpsistema.com</h1>
          <p className="text-slate-500 text-sm mt-1">
            Plataforma de Inteligência, Engenharia e Manutenção de Quadros de Comando (Monarch NICE3000new)
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-md p-8 border border-slate-200">
          <h2 className="text-xl font-semibold text-slate-800 mb-6">Acesso Técnico & Engenharia</h2>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
                Senha de Acesso
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 bg-blue-950 hover:bg-blue-900 disabled:bg-blue-300 text-white font-semibold rounded-lg transition-colors"
            >
              {isLoading ? 'Autenticando…' : 'Entrar na Plataforma'}
            </button>
          </form>
          <p className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-blue-800">
            <Link to="/recuperar-senha" className="underline">Esqueci a senha</Link>
            <Link to="/pedir-acesso" className="underline">Pedir acesso</Link>
            <Link to="/privacidade" className="underline">Privacidade</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
