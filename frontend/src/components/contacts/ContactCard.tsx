'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  Save,
  Loader2,
  ClipboardList,
  AlertTriangle,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { Contact, ExtractedContactData } from '@/types';
import {
  applyCpfMask,
  applyDateMask,
  formatPhone,
  getCategoryMeta,
} from '@/utils/formatters';
import { api, extractApiError } from '@/services/api';

interface ContactCardProps {
  contact: Contact;
  conversationId: string;
  open: boolean;
  onClose: () => void;
  onSaved: (updatedContact: Contact) => void;
}

export function ContactCard({
  contact,
  conversationId,
  open,
  onClose,
  onSaved,
}: ContactCardProps) {
  const [nome, setNome] = useState(contact.nome);
  const [telefone, setTelefone] = useState(contact.telefone);
  const [cpf, setCpf] = useState(contact.cpf || '');
  const [numeroConta, setNumeroConta] = useState(contact.numeroConta || '');
  const [dataNascimento, setDataNascimento] = useState(contact.dataNascimento || '');
  const [matricula, setMatricula] = useState(contact.matricula || '');
  const [setor, setSetor] = useState(contact.setor || '');
  const [observacoes, setObservacoes] = useState(contact.observacoes || '');

  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [aiPreviewNotice, setAiPreviewNotice] = useState<string | null>(null);
  const [aiConflicts, setAiConflicts] = useState<string[]>([]);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Sincroniza formulário quando troca o contato selecionado
  useEffect(() => {
    setNome(contact.nome);
    setTelefone(contact.telefone);
    setCpf(contact.cpf || '');
    setNumeroConta(contact.numeroConta || '');
    setDataNascimento(contact.dataNascimento || '');
    setMatricula(contact.matricula || '');
    setSetor(contact.setor || '');
    setObservacoes(contact.observacoes || '');
    setAiPreviewNotice(null);
    setAiConflicts([]);
  }, [contact]);

  if (!open) return null;

  const cat = getCategoryMeta(contact.categoria);

  const copyValue = async (label: string, value: string, key: string) => {
    if (!value.trim()) {
      toast.error(`O campo ${label} está vazio.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(value.trim());
      setCopiedField(key);
      toast.success(`${label} copiado para a área de transferência.`);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleCopyCdhuBundle = async () => {
    const missing: string[] = [];
    if (!numeroConta.trim()) missing.push('Número da Conta');
    if (!cpf.trim()) missing.push('CPF');
    if (!dataNascimento.trim()) missing.push('Data de Nascimento');

    if (missing.length > 0) {
      toast.warning(
        `Faltam dados obrigatórios para emissão: ${missing.join(', ')}.`
      );
      return;
    }

    const formatted = `Conta: ${numeroConta.trim()}\nCPF: ${cpf.trim()}\nData de Nascimento: ${dataNascimento.trim()}`;
    try {
      await navigator.clipboard.writeText(formatted);
      toast.success('Dados para emissão de parcela copiados com sucesso!');
    } catch {
      toast.error('Falha ao copiar dados para a área de transferência.');
    }
  };

  const handleFillWithAi = async () => {
    setExtracting(true);
    setAiConflicts([]);
    try {
      const res = await api.post<{ extracted: ExtractedContactData }>(
        '/ai/extract-contact-data',
        { conversationId }
      );
      const data = res.data.extracted;
      const filledFields: string[] = [];

      if (data.numero_conta) {
        if (!numeroConta.trim() || window.confirm(`Substituir Número da Conta atual (${numeroConta}) por "${data.numero_conta}"?`)) {
          setNumeroConta(data.numero_conta);
          filledFields.push('Número da Conta');
        }
      }
      if (data.cpf) {
        const masked = applyCpfMask(data.cpf);
        if (!cpf.trim() || window.confirm(`Substituir CPF atual (${cpf}) por "${masked}"?`)) {
          setCpf(masked);
          filledFields.push('CPF');
        }
      }
      if (data.data_nascimento) {
        const masked = applyDateMask(data.data_nascimento);
        if (!dataNascimento.trim() || window.confirm(`Substituir Data de Nascimento atual (${dataNascimento}) por "${masked}"?`)) {
          setDataNascimento(masked);
          filledFields.push('Data de Nascimento');
        }
      }
      if (data.observacoes) {
        if (!observacoes.trim()) {
          setObservacoes(data.observacoes);
          filledFields.push('Observações');
        }
      }

      if (data.conflitos && data.conflitos.length > 0) {
        setAiConflicts(data.conflitos);
      }

      if (filledFields.length > 0) {
        setAiPreviewNotice(
          `Campos preenchidos pela IA (${filledFields.join(', ')}). Revise e clique em "SALVAR ALTERAÇÕES".`
        );
        toast.success('Dados extraídos pela IA. Revise antes de salvar.');
      } else {
        setAiPreviewNotice(
          'Nenhum dado novo foi identificado no histórico desta conversa.'
        );
        toast.info('Nenhum dado adicional encontrado no histórico.');
      }
    } catch (err) {
      toast.error(
        extractApiError(err, 'Não foi possível extrair dados com a IA.')
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put<{ contact: Contact }>(`/contacts/${contact.id}`, {
        nome: nome.trim(),
        telefone: telefone.trim(),
        cpf: cpf.trim() || null,
        numeroConta: numeroConta.trim() || null,
        dataNascimento: dataNascimento.trim() || null,
        matricula: matricula.trim() || null,
        setor: setor.trim() || null,
        observacoes: observacoes.trim() || null,
      });

      setAiPreviewNotice(null);
      setAiConflicts([]);
      onSaved(res.data.contact);
      toast.success('Alterações salvas com sucesso no banco de dados.');
    } catch (err) {
      // Mantém os dados digitados em caso de erro
      toast.error(extractApiError(err, 'Não foi possível salvar as alterações.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-xl lg:static lg:z-0 lg:w-[26%] lg:min-w-[310px] lg:max-w-[380px] lg:shadow-none shrink-0">
      {/* Cabeçalho do card */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <User className="h-3.5 w-3.5" />
            Card do Contato
          </div>
          <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">
            {contact.nome}
          </h3>
          <p className="text-xs text-slate-500">{formatPhone(contact.telefone)}</p>
          <span
            className={`mt-1.5 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`} />
            {cat.label}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar card do contato"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Ação PREENCHER COM IA */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
        <button
          type="button"
          onClick={() => void handleFillWithAi()}
          disabled={extracting}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 shadow-xs transition hover:bg-brand-50 disabled:opacity-60"
        >
          {extracting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analisando histórico com IA...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              PREENCHER COM IA
            </>
          )}
        </button>

        {aiPreviewNotice && (
          <p className="mt-2 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2 text-[11px] text-blue-800">
            {aiPreviewNotice}
          </p>
        )}

        {aiConflicts.length > 0 && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
            <div className="flex items-center gap-1 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" />
              Possíveis conflitos no histórico:
            </div>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {aiConflicts.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Formulário dinâmico por categoria */}
      <form
        onSubmit={handleSave}
        className="flex flex-1 flex-col overflow-y-auto px-4 py-4 space-y-3.5"
      >
        {contact.categoria === 'CDHU' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Número da Conta
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={numeroConta}
                  onChange={(e) => setNumeroConta(e.target.value)}
                  placeholder="Ex: 12345678"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('Número da Conta', numeroConta, 'conta')}
                  title="Copiar número da conta"
                  className="rounded-lg border border-slate-200 px-2.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  {copiedField === 'conta' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                CPF
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => setCpf(applyCpfMask(e.target.value))}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('CPF', cpf, 'cpf')}
                  title="Copiar CPF"
                  className="rounded-lg border border-slate-200 px-2.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  {copiedField === 'cpf' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Data de Nascimento
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={dataNascimento}
                  onChange={(e) => setDataNascimento(applyDateMask(e.target.value))}
                  placeholder="DD/MM/AAAA"
                  maxLength={10}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
                />
                <button
                  type="button"
                  onClick={() =>
                    void copyValue('Data de Nascimento', dataNascimento, 'nasc')
                  }
                  title="Copiar data de nascimento"
                  className="rounded-lg border border-slate-200 px-2.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  {copiedField === 'nasc' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações / Status da Parcela
              </label>
              <textarea
                rows={4}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Parcela em aberto, solicitação de segunda via, dúvidas sobre pagamento..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleCopyCdhuBundle()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              <ClipboardList className="h-4 w-4" />
              COPIAR DADOS PARA EMISSÃO DE PARCELA
            </button>
          </>
        )}

        {contact.categoria === 'FUNCIONARIO_PREFEITURA' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Matrícula funcional
              </label>
              <input
                type="text"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                placeholder="Ex: 2045"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Setor / Secretaria
              </label>
              <input
                type="text"
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                placeholder="Ex: Secretaria Municipal de Educação"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                CPF
              </label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(applyCpfMask(e.target.value))}
                placeholder="000.000.000-00"
                maxLength={14}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações
              </label>
              <textarea
                rows={4}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Anotações internas sobre o atendimento do servidor..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>
          </>
        )}

        {contact.categoria === 'OUTROS' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Telefone
              </label>
              <input
                type="text"
                required
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações
              </label>
              <textarea
                rows={5}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Detalhes da solicitação ou encaminhamento..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
            </div>
          </>
        )}

        <div className="pt-2 mt-auto">
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold tracking-wide text-white shadow-xs transition hover:bg-brand-700 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            SALVAR ALTERAÇÕES
          </button>
        </div>
      </form>
    </aside>
  );
}
