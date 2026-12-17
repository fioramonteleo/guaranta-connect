'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserPlus,
  Loader2,
  X,
  Pencil,
  Power,
  Trash2,
  Shield,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { api, extractApiError } from '@/services/api';
import { ManagedUser } from '@/types';

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [nome, setNome] = useState('');
  const [username, setUsername] = useState('');
  const [senha, setSenha] = useState('');
  const [perfil, setPerfil] = useState<'ADMIN' | 'ATENDENTE'>('ATENDENTE');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ users: ManagedUser[] }>('/users');
      setUsers(res.data.users);
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao carregar usuários.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) return;
    if (user.perfil !== 'ADMIN') {
      toast.error('Acesso restrito a administradores.');
      router.replace('/');
      return;
    }
    void loadUsers();
  }, [authLoading, user, router, loadUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setNome('');
    setUsername('');
    setSenha('');
    setPerfil('ATENDENTE');
    setModalOpen(true);
  };

  const openEditModal = (u: ManagedUser) => {
    setEditingUser(u);
    setNome(u.nome);
    setUsername(u.username || '');
    setSenha('');
    setPerfil(u.perfil === 'ADMIN' ? 'ADMIN' : 'ATENDENTE');
    setModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !username.trim()) {
      toast.error('Preencha nome completo e nome de usuário.');
      return;
    }
    if (!editingUser && senha.length < 6) {
      toast.error('A senha deve possuir ao menos 6 caracteres.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          nome: nome.trim(),
          username: username.trim().toLowerCase(),
          perfil,
        };
        if (senha.trim()) payload.senha = senha;

        const res = await api.put<{ user: ManagedUser }>(
          `/users/${editingUser.id}`,
          payload
        );
        setUsers((prev) =>
          prev.map((item) => (item.id === editingUser.id ? res.data.user : item))
        );
        toast.success('Usuário atualizado com sucesso.');
      } else {
        const res = await api.post<{ user: ManagedUser }>('/users', {
          nome: nome.trim(),
          username: username.trim().toLowerCase(),
          senha,
          perfil,
        });
        setUsers((prev) => [res.data.user, ...prev]);
        toast.success('Usuário cadastrado com sucesso.');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível salvar o usuário.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: ManagedUser) => {
    const actionLabel = u.ativo ? 'desativar' : 'reativar';
    if (!window.confirm(`Deseja ${actionLabel} o usuário "${u.nome}"?`)) return;

    try {
      const res = await api.patch<{ user: ManagedUser }>(
        `/users/${u.id}/toggle-active`
      );
      setUsers((prev) =>
        prev.map((item) => (item.id === u.id ? res.data.user : item))
      );
      toast.success(
        res.data.user.ativo ? 'Usuário reativado.' : 'Usuário desativado.'
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível alterar a situação.'));
    }
  };

  const handleDelete = async (u: ManagedUser) => {
    if (
      !window.confirm(
        `Excluir definitivamente o usuário "${u.nome}"? Recomenda-se desativar em vez de excluir.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/users/${u.id}`);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      toast.success('Usuário excluído.');
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível excluir o usuário.'));
    }
  };

  if (user && user.perfil !== 'ADMIN') return null;

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-6 md:p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280]">
                <Shield className="h-3.5 w-3.5" />
                Área Administrativa
              </div>
              <h1 className="mt-1 text-lg font-semibold tracking-tight text-[#1F2937]">
                GERENCIAMENTO DE USUÁRIOS
              </h1>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium tracking-wide text-white transition hover:bg-[#1D4ED8]"
            >
              <UserPlus className="h-4 w-4" />
              NOVO USUÁRIO
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
            {loading ? (
              <div className="flex items-center justify-center py-14">
                <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-xs font-medium text-[#6B7280]">
                    <tr>
                      <th className="px-5 py-3">Nome</th>
                      <th className="px-5 py-3">Usuário</th>
                      <th className="px-5 py-3">Perfil</th>
                      <th className="px-5 py-3">Situação</th>
                      <th className="px-5 py-3">Data de cadastro</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] text-xs text-[#1F2937]">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F8FAFC]/60">
                        <td className="px-5 py-3.5 font-medium">{u.nome}</td>
                        <td className="px-5 py-3.5 font-mono text-[#6B7280]">
                          {u.username || '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${
                              u.perfil === 'ADMIN'
                                ? 'border-blue-200 bg-blue-50/70 text-blue-700'
                                : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#6B7280]'
                            }`}
                          >
                            {u.perfil === 'ADMIN' ? 'Administrador' : 'Atendente'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${
                              u.ativo
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                                : 'border-[#E5E7EB] bg-gray-100 text-[#6B7280]'
                            }`}
                          >
                            {u.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-[#6B7280]">
                          {new Date(u.createdAt).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Editar usuário"
                              className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              title={u.ativo ? 'Desativar' : 'Reativar'}
                              className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#1F2937]"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(u)}
                              title="Excluir"
                              className="rounded-md p-1.5 text-[#6B7280] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Novo / Editar Usuário */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5E7EB] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <h2 className="text-sm font-semibold text-[#1F2937]">
                {editingUser ? 'Editar Usuário' : 'Novo Usuário'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-[#6B7280] hover:bg-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveUser}
              autoComplete="off"
              className="space-y-4 p-5"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                  Nome completo
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome do servidor"
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                  Nome de usuário
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ex: maria.silva"
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                  {editingUser ? 'Nova senha (opcional)' : 'Senha'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  autoComplete="new-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder={
                    editingUser
                      ? 'Deixe em branco para manter a atual'
                      : 'Mínimo de 6 caracteres'
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                  Perfil
                </label>
                <select
                  value={perfil}
                  onChange={(e) =>
                    setPerfil(e.target.value as 'ADMIN' | 'ATENDENTE')
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="ATENDENTE">Atendente</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E5E7EB] px-4 py-2 text-xs font-medium text-[#6B7280] hover:bg-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
