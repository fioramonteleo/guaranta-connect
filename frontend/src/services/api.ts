import axios from 'axios';

// URL do servidor Node (Render) usado exclusivamente para WhatsApp Baileys e Socket.IO
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// Cliente principal: chama rotas /api/* locais do Next.js (Vercel + Neon direto, sem cold-start do Render!)
export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Cliente da ponte WhatsApp Baileys (Render): conexão QR, envio/encaminhamento de mensagens WhatsApp e backup
export const whatsappApi = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const attachToken = (config: import('axios').InternalAxiosRequestConfig) => {
  if (typeof window !== 'undefined') {
    const token = sessionStorage.getItem('gc_token');
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
};

api.interceptors.request.use(attachToken);
whatsappApi.interceptors.request.use(attachToken);

export function extractApiError(error: unknown, fallback = 'Ocorreu um erro na requisição.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
    }
    const data = error.response.data as { error?: string; details?: Array<{ message: string }> };
    if (data?.details && data.details.length > 0) {
      return data.details.map((d) => d.message).join(' ');
    }
    if (data?.error) return data.error;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
