import axios from 'axios';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  withCredentials: true,
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = sessionStorage.getItem('gc_token');
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function extractApiError(error: unknown, fallback = 'Ocorreu um erro na requisição.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Não foi possível conectar ao servidor. Verifique se o backend está ativo.';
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
