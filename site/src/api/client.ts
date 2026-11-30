import axios from 'axios';
import { supabase } from '../auth/cliente';

const apiClient = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: envia o token da sessão atual, se houver
apiClient.interceptors.request.use(async (config) => {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// Sem servidor, a hospedagem responde /api com a página do site e status 200: isso é falha, não resposta.
apiClient.interceptors.response.use((resposta) => {
  const tipo = String(resposta.headers['content-type'] ?? '');
  if (tipo.includes('text/html')) {
    return Promise.reject(new Error('A resposta não veio do servidor'));
  }
  return resposta;
});

export default apiClient;
