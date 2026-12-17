'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Save,
  Loader2,
  ClipboardList,
  AlertTriangle,
  RefreshCw,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Contact, ContactDivergence, ExtractedContactData } from '@/types';
import {
  applyCpfMask,
  applyDateMask,
  formatPhone,
  getCategoryMeta,
  getContactCategories,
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

  useEffect(() => {
    if (!open) return;
    api
      .get<{ divergences: ContactDivergence[] }>(`/contacts/${contact.id}/divergences`)
      .then((res) => setDivergences(res.data.divergences))
      .catch(() => {});
  }, [contact.id, contact.updatedAt, open]);

  if (!open) return null;

  const activeCategories = getContactCategories(contact);
  const isCdhu = activeCategories.includes('CDHU');
  const isFunc = activeCategories.includes('FUNCIONARIO_PREFEITURA');
  const isOnlyOther = !isCdhu && !isFunc;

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

      const conflictNote =
        data.conflitos && data.conflitos.length > 0
          ? ` Atenção: ${data.conflitos.join(' ')}`
          : '';

      if (filledFields.length > 0) {
        setIsDirty(true);
        setAiPreviewNotice(
          `Preenchido automaticamente (${filledFields.join(', ')}). Revise e salve.${conflictNote}`
        );
      } else if (conflictNote) {
        setAiPreviewNotice(conflictNote.trim());
      } else {
        setAiPreviewNotice('Nenhum dado novo encontrado no histórico.');
      }
    } catch (err) {
      toast.error(
        extractApiError(err, 'Não foi possível extrair dados no momento.')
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
        toast.success('Dado atualizado.');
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
    <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-[#d1d7db] bg-white lg:static lg:z-0 lg:w-[340px] shrink-0">
      {/* Cabeçalho estilo WhatsApp */}
      <div className="flex h-14 items-center justify-between border-b border-[#e9edef] bg-[#f0f2f5] px-4 shrink-0">
        <span className="text-[14px] font-medium text-[#111b21]">
          Dados do contato
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar dados do contato"
          className="rounded p-1.5 text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Identificação do contato */}
      <div className="flex items-center gap-3 border-b border-[#e9edef] px-4 py-3.5">
        <DefaultContactAvatar size="md" />
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-[#111b21]">
            {contact.nome}
          </h3>
          <p className="text-xs text-[#667781]">{formatPhone(contact.telefone)}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {activeCategories.map((c) => {
              const meta = getCategoryMeta(c);
              return (
                <span
                  key={c}
                  className={`inline-block rounded border px-1.5 py-[1px] text-[10px] font-medium ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {remoteUpdatePending && (
        <div className="border-b border-[#e9edef] bg-[#f0f2f5] px-4 py-2 text-xs text-[#111b21] flex items-center justify-between gap-2">
          <span>Dados atualizados em segundo plano.</span>
          <button
            type="button"
            onClick={() => applyContactToForm(contact)}
            className="inline-flex items-center gap-1 font-medium text-[#2563EB] underline"
          >
            <RefreshCw className="h-3 w-3" />
            Aplicar
          </button>
        </div>
      )}

      {divergences.length > 0 && (
        <div className="border-b border-[#e9edef] bg-amber-50/70 px-4 py-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" />
            Divergência pendente de revisão
          </div>
          {divergences.map((div) => (
            <div
              key={div.id}
              className="rounded border border-amber-200 bg-white p-2 text-[11px] text-[#111b21]"
            >
              <p>
                <span className="font-medium uppercase">{div.campo}:</span>{' '}
                <span className="font-mono">{div.valorAtual}</span> →{' '}
                <span className="font-mono font-semibold">{div.valorSugerido}</span>
              </p>
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleResolveDivergence(div.id, 'ACEITO')}
                  className="rounded bg-[#2563EB] px-2 py-0.5 text-[10px] font-medium text-white"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  onClick={() => void handleResolveDivergence(div.id, 'DESCARTADO')}
                  className="rounded border border-[#d1d7db] px-2 py-0.5 text-[10px] text-[#54656f]"
                >
                  Manter atual
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Extração discreta */}
      <div className="border-b border-[#e9edef] px-4 py-2">
        <button
          type="button"
          onClick={() => void handleFillWithAi()}
          disabled={extracting}
          className="flex w-full items-center justify-center gap-1.5 rounded border border-[#d1d7db] bg-white px-3 py-1.5 text-xs font-medium text-[#3b4a54] hover:bg-[#f0f2f5] disabled:opacity-60"
        >
          {extracting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analisando histórico...
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              Extrair dados da conversa
            </>
          )}
        </button>
        {aiPreviewNotice && (
          <p className="mt-1 text-[11px] text-[#667781]">{aiPreviewNotice}</p>
        )}
      </div>

      {/* Formulário */}
      <form
        onSubmit={handleSave}
        className="flex flex-1 flex-col overflow-y-auto px-4 py-3.5 space-y-3.5"
      >
        {isCdhu && (
          <>
            <div>
              <label className="mb-1 block text-xs text-[#667781]">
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
                  className="flex-1 rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('Número da Conta', numeroConta, 'conta')}
                  title="Copiar"
                  className="rounded border border-[#d1d7db] px-2 text-[#54656f] hover:bg-[#f0f2f5]"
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
              <label className="mb-1 block text-xs text-[#667781]">CPF</label>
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
                  className="flex-1 rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('CPF', cpf, 'cpf')}
                  title="Copiar"
                  className="rounded border border-[#d1d7db] px-2 text-[#54656f] hover:bg-[#f0f2f5]"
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
              <label className="mb-1 block text-xs text-[#667781]">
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
                  className="flex-1 rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    void copyValue('Data de Nascimento', dataNascimento, 'nasc')
                  }
                  title="Copiar"
                  className="rounded border border-[#d1d7db] px-2 text-[#54656f] hover:bg-[#f0f2f5]"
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
              <label className="mb-1 block text-xs text-[#667781]">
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
                  className="flex-1 rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void copyValue('Observações', observacoes, 'obs')}
                  title="Copiar"
                  className="rounded border border-[#d1d7db] p-2 text-[#54656f] hover:bg-[#f0f2f5]"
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

        {isFunc && (
          <>
            {isCdhu && (
              <div className="border-t border-[#e9edef] pt-3">
                <span className="text-[11px] font-medium uppercase text-[#667781]">
                  Dados Funcionais (Prefeitura)
                </span>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs text-[#667781]">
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
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#667781]">
                Matrícula funcional
              </label>
              <input
                type="text"
                value={matricula}
                onChange={(e) => {
                  setMatricula(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#667781]">
                Setor / Secretaria
              </label>
              <input
                type="text"
                value={setor}
                onChange={(e) => {
                  setSetor(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {!isCdhu && (
              <>
                <div>
                  <label className="mb-1 block text-xs text-[#667781]">CPF</label>
                  <input
                    type="text"
                    value={cpf}
                    onChange={(e) => {
                      setCpf(applyCpfMask(e.target.value));
                      setIsDirty(true);
                    }}
                    placeholder="000.000.000-00"
                    maxLength={14}
                    className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#667781]">
                    Observações
                  </label>
                  <textarea
                    rows={4}
                    value={observacoes}
                    onChange={(e) => {
                      setObservacoes(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </>
            )}
          </>
        )}

        {isOnlyOther && (
          <>
            <div>
              <label className="mb-1 block text-xs text-[#667781]">Nome</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#667781]">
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
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            {contact.categoria === 'CLT' && (
              <div>
                <label className="mb-1 block text-xs text-[#667781]">CPF</label>
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => {
                    setCpf(applyCpfMask(e.target.value));
                    setIsDirty(true);
                  }}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-[#667781]">
                Observações
              </label>
              <textarea
                rows={4}
                value={observacoes}
                onChange={(e) => {
                  setObservacoes(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded border border-[#d1d7db] px-2.5 py-1.5 text-sm text-[#111b21] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </>
        )}

        <div className="mt-auto space-y-2 pt-3 border-t border-[#e9edef]">
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            SALVAR ALTERAÇÕES
          </button>

          {isCdhu && (
            <button
              type="button"
              onClick={() => void handleCopyCdhuBundle()}
              className="flex w-full items-center justify-center gap-2 rounded border border-[#d1d7db] bg-white px-4 py-2 text-xs font-medium text-[#111b21] hover:bg-[#f0f2f5]"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#54656f]" />
              COPIAR DADOS PARA PARCELA
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
