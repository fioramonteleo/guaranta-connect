'use client';

import React, { useState } from 'react';
import { X, Loader2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, extractApiError } from '@/services/api';
import { ContactCategory, Conversation } from '@/types';

interface NewContactModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (conversation: Conversation) => void;
}

export function NewContactModal({ open, onClose, onCreated }: NewContactModalProps) {
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [categorias, setCategorias] = useState<ContactCategory[]>(['OUTROS']);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const toggleCategory = (cat: ContactCategory) => {
    setCategorias((prev) => {
      if (prev.includes(cat)) {
        return prev.length === 1 ? prev : prev.filter((c) => c !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !telefone.trim()) {
      toast.error('Informe nome e telefone do contato.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.post<{ conversation: Conversation }>('/contacts', {
        nome: nome.trim(),
        telefone: telefone.trim(),
        categoria: categorias[0],
        categorias,
      });
      toast.success('Contato cadastrado e conversa iniciada.');
      onCreated(res.data.conversation);
      setNome('');
      setTelefone('');
      setCategorias(['OUTROS']);
      onClose();
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível criar o contato.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Novo Atendimento / Contato
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome completo
            </label>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: João da Silva"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Telefone (com DDD)
            </label>
            <input
              type="text"
              required
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              placeholder="Ex: 5514999990000"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#3b4a54]">
              Categorias (selecione uma ou mais)
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'OUTROS', label: 'Outros' },
                  { key: 'CDHU', label: 'CDHU' },
                  { key: 'FUNCIONARIO_PREFEITURA', label: 'Funcionário' },
                ] as Array<{ key: ContactCategory; label: string }>
              ).map((opt) => {
                const active = categorias.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleCategory(opt.key)}
                    className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-[#d1d7db] bg-white text-[#54656f] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Criar atendimento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
