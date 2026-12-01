import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import AssetsPage from './pages/AssetsPage';
import AssetDetailPage from './pages/AssetDetailPage';
import WorkOrderDetailPage from './pages/WorkOrderDetailPage';
import QRScanPage from './pages/QRScanPage';
import ReportsPage from './pages/ReportsPage';
import DiagnosticCatalogPage from './pages/DiagnosticCatalogPage';
import WiringConfiguratorPage from './pages/WiringConfiguratorPage';
import PedirAcesso from './pages/acesso/PedirAcesso';
import { Confirmar, NovaSenha, Recuperar } from './pages/acesso/Senha';
import Privacidade from './pages/acesso/Privacidade';
import Pedidos from './pages/acesso/Pedidos';
import Assistente from './pages/Assistente';
import Fichas from './pages/Fichas';
import Conexoes from './pages/conexoes/Conexoes';
import Guarda from './pages/producao/Guarda';
import Niveis from './pages/producao/Niveis';
import Nivel from './pages/producao/Nivel';
import TelaBorne from './pages/producao/TelaBorne';
import FotoEditor from './pages/producao/FotoEditor';
import RecorteEditor, { NovoRecorte } from './pages/producao/RecorteEditor';
import Conferencia from './pages/producao/Conferencia';

export default function App() {
  return (
    <Routes>
      {/* Rota pública */}
      <Route path="/login" element={<LoginPage />} />
      {/* Endereços usados nos e-mails e nos retornos configurados no Supabase */}
      <Route path="/entrar" element={<Navigate to="/login" replace />} />
      <Route path="/pedir-acesso" element={<PedirAcesso />} />
      <Route path="/recuperar-senha" element={<Recuperar />} />
      <Route path="/nova-senha" element={<NovaSenha />} />
      <Route path="/confirmar" element={<Confirmar />} />
      <Route path="/privacidade" element={<Privacidade />} />

      {/* Rotas protegidas dentro do Layout IMIP / VerticalParts */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/assets/:assetId" element={<AssetDetailPage />} />
          <Route
            path="/assets/:assetId/work-orders/:woId"
            element={<WorkOrderDetailPage />}
          />
          <Route path="/diagnostico" element={<DiagnosticCatalogPage />} />
          <Route path="/configurador" element={<WiringConfiguratorPage />} />
          <Route path="/qr-scan" element={<QRScanPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/pedidos" element={<Pedidos />} />
          <Route path="/assistente" element={<Assistente />} />
          <Route path="/fichas" element={<Fichas />} />
          <Route path="/conexoes" element={<Conexoes />} />
          {/* Fora da Guarda: lê o quadro de novo a cada gravação sem perder filtros e avisos da tela */}
          <Route path="/producao/foto/:componente" element={<FotoEditor />} />
          <Route path="/producao/recorte/novo/:nivel" element={<NovoRecorte />} />
          <Route path="/producao/recorte/:id" element={<RecorteEditor />} />
          <Route path="/producao/conferencia" element={<Conferencia />} />
          <Route path="/producao" element={<Guarda />}>
            <Route index element={<Niveis />} />
            <Route path="nivel/:numero" element={<Nivel />} />
            <Route path="borne/:id" element={<TelaBorne />} />
          </Route>
        </Route>
      </Route>

      {/* Redirecionamento raiz */}
      <Route path="/" element={<Navigate to="/assets" replace />} />
      <Route path="*" element={<Navigate to="/assets" replace />} />
    </Routes>
  );
}
