'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  Save,
  Loader2,
  ClipboardList,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { Contact, ContactDivergence, ExtractedContactData } from '@/types';
import {
  applyCpfMask,
  applyDateMask,
  formatPhone,
  getCategoryMeta,
} from '@/utils/formatters';
import { api, extractApiError } from '@/services/api';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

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

  const [isDirty, setIsDirty] = useState(false);
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false);
  const [divergences, setDivergences] = useState<ContactDivergence[]>([]);

  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [aiPreviewNotice, setAiPreviewNotice] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const prevContactIdRef = useRef<string>(contact.id);

  const applyContactToForm = (c: Contact) => {
    setNome(c.nome);
    setTelefone(c.telefone);
    setCpf(c.cpf || '');
    setNumeroConta(c.numeroConta || '');
    setDataNascimento(c.dataNascimento || '');
    setMatricula(c.matricula || '');
    setSetor(c.setor || '');
    setObservacoes(c.observacoes || '');
    setIsDirty(false);
    setRemoteUpdatePending(false);
  };

  // Sincronização inteligente com atualizações em tempo real (Socket.IO / IA Cron):
  // Se trocou de contato, reinicia; se é o mesmo contato e o usuário está editando,
  // NÃO sobrescreve — exibe aviso para reconciliar.
  useEffect(() => {
    if (prevContactIdRef.current !== contact.id) {
      prevContactIdRef.current = contact.id;
      applyContactToForm(contact);
      setAiPreviewNotice(null);
      return;
    }

    if (isDirty) {
      setRemoteUpdatePending(true);
    } else {
      applyContactToForm(contact);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact]);

  // Busca divergências pendentes da IA para este contato
  useEffect(() => {
    if (!open) return;
    api
      .get<{ divergences: ContactDivergence[] }>(`/contacts/${contact.id}/divergences`)
      .then((res) => setDivergences(res.data.divergences))
      .catch(() => {});
  }, [contact.id, contact.updatedAt, open]);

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
      toast.success(`${label} copiado.`);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast.error('Não foi possível copiar.');
    }
  };

  const handleCopyCdhuBundle = async () => {
    const missing: string[] = [];
    if (!numeroConta.trim()) missing.push('Número da Conta');
    if (!cpf.trim()) missing.push('CPF');
    if (!dataNascimento.trim()) missing.push('Data de Nascimento');

    if (missing.length > 0) {
      toast.warning(`Faltam dados para cópia: ${missing.join(', ')}.`);
      return;
    }

    const formatted = `Conta: ${numeroConta.trim()}\nCPF: ${cpf.trim()}\nData de Nascimento: ${dataNascimento.trim()}`;
    try {
      await navigator.clipboard.writeText(formatted);
      toast.success('Dados para parcela copiados.');
    } catch {
      toast.error('Falha ao copiar dados.');
    }
  };

  const handleFillWithAi = async () => {
    setExtracting(true);
    try {
      const res = await api.post<{ extracted: ExtractedContactData }>(
        '/ai/extract-contact-data',
        { conversationId }
      );
      const data = res.data.extracted;
      const filledFields: string[] = [];

      if (data.numero_conta && !numeroConta.trim()) {
        setNumeroConta(data.numero_conta);
        filledFields.push('Número da Conta');
      }
      if (data.cpf && !cpf.trim()) {
        setCpf(applyCpfMask(data.cpf));
        filledFields.push('CPF');
      }
      if (data.data_nascimento && !dataNascimento.trim()) {
        setDataNascimento(applyDateMask(data.data_nascimento));
        filledFields.push('Data de Nascimento');
      }
      if (data.observacoes && !observacoes.trim()) {
        setObservacoes(data.observacoes);
        filledFields.push('Observações');
      }

      if (filledFields.length > 0) {
        setIsDirty(true);
        setAiPreviewNotice(
          `Preenchido pela IA (${filledFields.join(', ')}). Revise e salve.`
        );
      } else {
        setAiPreviewNotice('Nenhum dado novo encontrado no histórico.');
      }
    } catch (err) {
      toast.error(
        extractApiError(err, 'Não foi possível extrair dados com a IA.')
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleResolveDivergence = async (
    divId: string,
    action: 'ACEITO' | 'DESCARTADO'
  ) => {
    try {
      const res = await api.patch<{ contact: Contact }>(
        `/contacts/divergences/${divId}`,
        { action }
      );
      setDivergences((prev) => prev.filter((d) => d.id !== divId));
      onSaved(res.data.contact);
      if (action === 'ACEITO') {
        applyContactToForm(res.data.contact);
        toast.success('Dado atualizado conforme revisão.');
      } else {
        toast.info('Divergência descartada.');
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao resolver divergência.'));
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
      setIsDirty(false);
      setRemoteUpdatePending(false);
      onSaved(res.data.contact);
      toast.success('Alterações salvas.');
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível salvar as alterações.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-[#E5E7EB] bg-white lg:static lg:z-0 lg:w-[27%] lg:min-w-[310px] lg:max-w-[370px] shrink-0">
      {/* Topo do card */}
      <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <DefaultContactAvatar size="md" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[#1F2937]">
              {contact.nome}
            </h3>
            <p className="text-xs text-[#6B7280]">{formatPhone(contact.telefone)}</p>
            <span
              className={`mt-1 inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
            >
              {cat.label}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar Card do Contato"
          className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Aviso de reconciliação quando atualização em tempo real chega durante edição */}
      {remoteUpdatePending && (
        <div className="border-b border-[#E5E7EB] bg-[#EFF6FF] px-5 py-2.5 text-xs text-[#1D4ED8] flex items-center justify-between gap-2">
          <span>Dados atualizados em segundo plano.</span>
          <button
            type="button"
            onClick={() => applyContactToForm(contact)}
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            <RefreshCw className="h-3 w-3" />
            Aplicar
          </button>
        </div>
      )}

      {/* Divergências detectadas pela IA aguardando revisão humana */}
      {divergences.length > 0 && (
        <div className="border-b border-[#E5E7EB] bg-amber-50/70 px-5 py-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" />
            Divergência detectada pela IA
          </div>
          {divergences.map((div) => (
            <div
              key={div.id}
              className="rounded-md border border-amber-200 bg-white p-2.5 text-[11px] text-[#1F2937]"
            >
              <p>
                <span className="font-medium uppercase">{div.campo}:</span> atual{' '}
                <span className="font-mono">{div.valorAtual}</span> → sugerido{' '}
                <span className="font-mono font-semibold">{div.valorSugerido}</span>
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleResolveDivergence(div.id, 'ACEITO')}
                  className="rounded bg-[#2563EB] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#1D4ED8]"
                >
                  Aceitar novo
                </button>
                <button
                  type="button"
                  onClick={() => void handleResolveDivergence(div.id, 'DESCARTADO')}
                  className="rounded border border-[#E5E7EB] px-2 py-1 text-[10px] text-[#6B7280] hover:bg-[#F8FAFC]"
                >
                  Manter atual
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ação discreta PREENCHER COM IA */}
      <div className="border-b border-[#E5E7EB] bg-[#F8FAFC] px-5 py-2.5">
        <button
          type="button"
          onClick={() => void handleFillWithAi()}
          disabled={extracting}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#2563EB] transition hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          {extracting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analisando com IA...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Preencher com IA
            </>
          )}
        </button>
        {aiPreviewNotice && (
          <p className="mt-1.5 text-[11px] text-[#6B7280]">{aiPreviewNotice}</p>
        )}
      </div>

      {/* Formulário */}
      <form
        onSubmit={handleSave}
        className="flex flex-1 flex-col overflow-y-auto px-5 py-4 space-y-4"
      >
        {contact.categoria === 'CDHU' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Número da Conta
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={numeroConta}
                  onChange={(e) => {
                    setNumeroConta(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="00000000"
                  className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('Número da Conta', numeroConta, 'conta')}
                  title="Copiar"
                  className="rounded-lg border border-[#E5E7EB] px-2.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
                >
                  {copiedField === 'conta' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                CPF
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => {
                    setCpf(applyCpfMask(e.target.value));
                    setIsDirty(true);
                  }}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('CPF', cpf, 'cpf')}
                  title="Copiar"
                  className="rounded-lg border border-[#E5E7EB] px-2.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
                >
                  {copiedField === 'cpf' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Data de Nascimento
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={dataNascimento}
                  onChange={(e) => {
                    setDataNascimento(applyDateMask(e.target.value));
                    setIsDirty(true);
                  }}
                  placeholder="DD/MM/AAAA"
                  maxLength={10}
                  className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    void copyValue('Data de Nascimento', dataNascimento, 'nasc')
                  }
                  title="Copiar"
                  className="rounded-lg border border-[#E5E7EB] px-2.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
                >
                  {copiedField === 'nasc' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Observações / Status da Parcela
              </label>
              <div className="flex items-start gap-1.5">
                <textarea
                  rows={4}
                  value={observacoes}
                  onChange={(e) => {
                    setObservacoes(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Anotações sobre a parcela..."
                  className="flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('Observações', observacoes, 'obs')}
                  title="Copiar"
                  className="rounded-lg border border-[#E5E7EB] p-2.5 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
                >
                  {copiedField === 'obs' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {contact.categoria === 'FUNCIONARIO_PREFEITURA' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Matrícula funcional
              </label>
              <input
                type="text"
                value={matricula}
                onChange={(e) => {
                  setMatricula(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Setor / Secretaria
              </label>
              <input
                type="text"
                value={setor}
                onChange={(e) => {
                  setSetor(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                CPF
              </label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => {
                  setCpf(applyCpfMask(e.target.value));
                  setIsDirty(true);
                }}
                placeholder="000.000.000-00"
                maxLength={14}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Observações
              </label>
              <textarea
                rows={4}
                value={observacoes}
                onChange={(e) => {
                  setObservacoes(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </>
        )}

        {(contact.categoria === 'CLT' || contact.categoria === 'OUTROS') && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Nome
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Telefone
              </label>
              <input
                type="text"
                required
                value={telefone}
                onChange={(e) => {
                  setTelefone(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {contact.categoria === 'CLT' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                  CPF
                </label>
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => {
                    setCpf(applyCpfMask(e.target.value));
                    setIsDirty(true);
                  }}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280]">
                Observações
              </label>
              <textarea
                rows={4}
                value={observacoes}
                onChange={(e) => {
                  setObservacoes(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </>
        )}

        {/* Dois botões principais na parte inferior */}
        <div className="mt-auto space-y-2 pt-3 border-t border-[#E5E7EB]">
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-medium tracking-wide text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            SALVAR ALTERAÇÕES
          </button>

          {contact.categoria === 'CDHU' && (
            <button
              type="button"
              onClick={() => void handleCopyCdhuBundle()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-medium tracking-wide text-[#1F2937] transition hover:bg-[#F8FAFC]"
            >
              <ClipboardList className="h-4 w-4 text-[#6B7280]" />
              COPIAR DADOS PARA PARCELA
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
