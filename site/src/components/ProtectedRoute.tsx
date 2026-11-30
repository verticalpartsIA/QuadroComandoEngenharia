import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function ProtectedRoute() {
  const situacao = useAuthStore((s) => s.situacao);

  if (situacao === 'carregando') {
    return (
      <p role="status" className="p-6 text-slate-600">
        Carregando…
      </p>
    );
  }
  if (situacao !== 'dentro') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
