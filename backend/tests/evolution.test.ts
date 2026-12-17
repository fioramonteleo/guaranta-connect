import fs from 'fs';
import path from 'path';
import http from 'http';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { socketManager } from '../src/sockets/socketManager';
import { geminiService } from '../src/ai/geminiService';
import { analyzeConversationById } from '../src/ai/aiClassificationService';
import { findPendingConversationsForAi } from '../src/jobs/aiClassificationJob';

const app = createApp();
let server: http.Server;
let port: number;
let adminToken: string;
let atendenteToken: string;

const createdContactIds: string[] = [];
const createdUserIds: string[] = [];

async function createTestConv(params: {
  nome: string;
  telefone: string;
  categoria?: string;
  cpf?: string | null;
  numeroConta?: string | null;
  dataNascimento?: string | null;
  messages: string[];
}) {
  const contact = await prisma.contact.create({
    data: {
      nome: params.nome,
      telefone: params.telefone,
      categoria: params.categoria || 'OUTROS',
      cpf: params.cpf ?? null,
      numeroConta: params.numeroConta ?? null,
      dataNascimento: params.dataNascimento ?? null,
    },
  });
  createdContactIds.push(contact.id);

  const now = Date.now();
  const conv = await prisma.conversation.create({
    data: {
      contactId: contact.id,
      status: 'ABERTO',
      lastMessageAt: new Date(now),
      lastAiCheckedAt: null,
    },
  });

  for (let i = 0; i < params.messages.length; i++) {
    await prisma.message.create({
      data: {
        conversationId: conv.id,
        conteudo: params.messages[i],
        direcao: 'INBOUND',
        status: 'DELIVERED',
        timestamp: new Date(now - (params.messages.length - i) * 1000),
      },
    });
  }

  return { contact, conversation: conv };
}

describe('Evolução Guarantã Connect — 14 Cenários Obrigatórios', () => {
  beforeAll(async () => {
    await prisma.$connect();
    server = http.createServer(app);
    socketManager.init(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 4098;
        resolve();
      });
    });

    const resAdmin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', senha: 'admin123' });
    adminToken = resAdmin.body.token;

    const resAtend = await request(app)
      .post('/api/auth/login')
      .send({ username: 'atendimento', senha: 'atendente123' });
    atendenteToken = resAtend.body.token;
  });

  afterAll(async () => {
    if (createdContactIds.length > 0) {
      await prisma.contact.deleteMany({ where: { id: { in: createdContactIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('Teste 1 — Extrai CPF, conta (preservando zeros à esquerda) e data em mensagens separadas', async () => {
    const { contact, conversation } = await createTestConv({
      nome: 'Teste Extração Completa',
      telefone: '5514997000001',
      messages: [
        'Bom dia, gostaria de consultar minha parcela.',
        'Minha conta é 00123456.',
        'Meu CPF é 52998224725.',
        'Nasci em 15 de abril de 1980.',
      ],
    });

    const spy = vi
      .spyOn(geminiService, 'classifyAndExtractConversation')
      .mockResolvedValueOnce({
        category: 'CDHU',
        numero_conta: '00123456',
        cpf: '52998224725',
        data_nascimento: '15 de abril de 1980',
      });

    const outcome = await analyzeConversationById(conversation.id);
    spy.mockRestore();

    expect(outcome.updated).toBe(true);
    const updated = await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } });
    expect(updated.categoria).toBe('CDHU');
    expect(updated.numeroConta).toBe('00123456');
    expect(updated.cpf).toBe('529.982.247-25');
    expect(updated.dataNascimento).toBe('15/04/1980');
  });

  it('Teste 2 — Dados incompletos: preenche somente o CPF e mantém conta/nascimento inalterados', async () => {
    const { contact, conversation } = await createTestConv({
      nome: 'Teste Dados Incompletos',
      telefone: '5514997000002',
      messages: ['Meu CPF é 529.982.247-25'],
    });

    const spy = vi
      .spyOn(geminiService, 'classifyAndExtractConversation')
      .mockResolvedValueOnce({
        category: 'Outros',
        numero_conta: null,
        cpf: '529.982.247-25',
        data_nascimento: null,
      });

    await analyzeConversationById(conversation.id);
    spy.mockRestore();

    const updated = await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } });
    expect(updated.cpf).toBe('529.982.247-25');
    expect(updated.numeroConta).toBeNull();
    expect(updated.dataNascimento).toBeNull();
  });

  it('Teste 3 — Preservação de dados: não sobrescreve CPF e conta existentes quando IA retorna null', async () => {
    const { contact, conversation } = await createTestConv({
      nome: 'Teste Preservação',
      telefone: '5514997000003',
      categoria: 'CDHU',
      cpf: '529.982.247-25',
      numeroConta: '77889900',
      messages: ['Obrigado pelo retorno!'],
    });

    const spy = vi
      .spyOn(geminiService, 'classifyAndExtractConversation')
      .mockResolvedValueOnce({
        category: 'CDHU',
        numero_conta: null,
        cpf: null,
        data_nascimento: null,
      });

    await analyzeConversationById(conversation.id);
    spy.mockRestore();

    const updated = await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } });
    expect(updated.cpf).toBe('529.982.247-25');
    expect(updated.numeroConta).toBe('77889900');
  });

  it('Teste 4 — Divergência: não sobrescreve CPF existente e registra ContactDivergence', async () => {
    const { contact, conversation } = await createTestConv({
      nome: 'Teste Divergência',
      telefone: '5514997000004',
      categoria: 'CDHU',
      cpf: '529.982.247-25',
      messages: ['Na verdade o CPF é 111.444.777-35'],
    });

    const spy = vi
      .spyOn(geminiService, 'classifyAndExtractConversation')
      .mockResolvedValueOnce({
        category: 'CDHU',
        numero_conta: null,
        cpf: '111.444.777-35',
        data_nascimento: null,
      });

    const outcome = await analyzeConversationById(conversation.id);
    spy.mockRestore();

    const updated = await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } });
    expect(updated.cpf).toBe('529.982.247-25');
    expect(outcome.divergencesDetected).toContain('cpf');

    const divs = await prisma.contactDivergence.findMany({
      where: { contactId: contact.id, status: 'PENDENTE' },
    });
    expect(divs.length).toBe(1);
    expect(divs[0].valorSugerido).toBe('111.444.777-35');
  });

  it('Testes 5, 6, 7 e 8 — Classifica corretamente Funcionário, CLT, CDHU e Outros', async () => {
    const cases = [
      { nome: 'T5 Func', tel: '5514997000005', msg: 'Dúvida sobre holerite e férias', aiCat: 'Funcionário', expected: 'FUNCIONARIO_PREFEITURA' },
      { nome: 'T6 CLT', tel: '5514997000006', msg: 'Registro em carteira CLT e rescisão trabalhista', aiCat: 'CLT', expected: 'CLT' },
      { nome: 'T7 CDHU', tel: '5514997000007', msg: 'Segunda via de parcela habitacional CDHU', aiCat: 'CDHU', expected: 'CDHU' },
      { nome: 'T8 Outros', tel: '5514997000008', msg: 'Qual o horário de atendimento do departamento?', aiCat: 'Outros', expected: 'OUTROS' },
    ];

    for (const c of cases) {
      const { contact, conversation } = await createTestConv({
        nome: c.nome,
        telefone: c.tel,
        messages: [c.msg],
      });
      const spy = vi
        .spyOn(geminiService, 'classifyAndExtractConversation')
        .mockResolvedValueOnce({
          category: c.aiCat,
          numero_conta: null,
          cpf: null,
          data_nascimento: null,
        });
      await analyzeConversationById(conversation.id);
      spy.mockRestore();

      const updated = await prisma.contact.findUniqueOrThrow({ where: { id: contact.id } });
      expect(updated.categoria).toBe(c.expected);
    }
  });

  it('Testes 9 e 10 — Eficiência do Cron: não reanalisa sem nova mensagem; volta a ser elegível após nova mensagem', async () => {
    const { conversation } = await createTestConv({
      nome: 'Teste Eficiência Cron',
      telefone: '5514997000009',
      messages: ['Olá, preciso de informações.'],
    });

    const spy = vi
      .spyOn(geminiService, 'classifyAndExtractConversation')
      .mockResolvedValueOnce({
        category: 'Outros',
        numero_conta: null,
        cpf: null,
        data_nascimento: null,
      });

    await analyzeConversationById(conversation.id);
    spy.mockRestore();

    // Teste 9: Não deve estar pendente
    const pendingAfterCheck = await findPendingConversationsForAi(100);
    expect(pendingAfterCheck.some((p) => p.id === conversation.id)).toBe(false);

    // Teste 10: Recebe nova mensagem -> volta a ficar elegível
    const futureTs = new Date(Date.now() + 5000);
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        conteudo: 'Minha parcela habitacional venceu.',
        direcao: 'INBOUND',
        status: 'DELIVERED',
        timestamp: futureTs,
      },
    });
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: futureTs },
    });

    const pendingAfterNewMsg = await findPendingConversationsForAi(100);
    expect(pendingAfterNewMsg.some((p) => p.id === conversation.id)).toBe(true);
  });

  it('Teste 11 — Sincronização Socket.IO: emite conversation:updated quando IA atualiza contato', async () => {
    const { conversation } = await createTestConv({
      nome: 'Teste Socket Sync',
      telefone: '5514997000011',
      messages: ['Preciso da segunda via da parcela CDHU, conta 00998877.'],
    });

    const receivedEvent = new Promise<{ id: string; contact: { numeroConta: string } }>((resolve, reject) => {
      const client = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        auth: { token: adminToken },
        reconnection: false,
      });
      const timer = setTimeout(() => {
        client.close();
        reject(new Error('Timeout esperando conversation:updated'));
      }, 5000);

      client.on('connect', () => {
        const spy = vi
          .spyOn(geminiService, 'classifyAndExtractConversation')
          .mockResolvedValueOnce({
            category: 'CDHU',
            numero_conta: '00998877',
            cpf: null,
            data_nascimento: null,
          });
        void analyzeConversationById(conversation.id).finally(() => spy.mockRestore());
      });

      client.on('conversation:updated', (payload) => {
        if (payload.id === conversation.id) {
          clearTimeout(timer);
          client.close();
          resolve(payload);
        }
      });
    });

    const payload = await receivedEvent;
    expect(payload.id).toBe(conversation.id);
    expect(payload.contact.numeroConta).toBe('00998877');
  });

  it('Teste 12 — Proteção de usuários: ATENDENTE recebe 403 em /api/users; ADMIN gerencia usuários com proteções', async () => {
    const forbidden = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nome: 'Novo Atendente Teste',
        username: 'atendente.teste.auto',
        senha: 'Password123',
        perfil: 'ATENDENTE',
      });
    expect(created.status).toBe(201);
    createdUserIds.push(created.body.user.id);

    // Rejeita username duplicado
    const dup = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nome: 'Outro',
        username: 'atendente.teste.auto',
        senha: 'Password123',
        perfil: 'ATENDENTE',
      });
    expect(dup.status).toBe(409);

    // Desativa e reativa
    const toggled = await request(app)
      .patch(`/api/users/${created.body.user.id}/toggle-active`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(toggled.status).toBe(200);
    expect(toggled.body.user.ativo).toBe(false);
  });

  it('Teste 13 — Carregamento manual por categoria (CDHU, FUNCIONARIO, CLT, OUTROS, ALL)', async () => {
    for (const cat of ['ALL', 'CDHU', 'FUNCIONARIO', 'CLT', 'OUTROS']) {
      const res = await request(app)
        .get(`/api/conversations?category=${cat}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.conversations)).toBe(true);
    }
  });

  it('Teste 14 — Tela de login inicia com campos vazios, autocomplete seguro e sem credenciais hardcoded', () => {
    const loginPath = path.resolve(
      process.cwd(),
      '..',
      'frontend',
      'src',
      'app',
      'login',
      'page.tsx'
    );
    const content = fs.readFileSync(loginPath, 'utf-8');
    expect(content).toContain("useState('')");
    expect(content).toContain('autoComplete="off"');
    expect(content).toContain('autoComplete="new-password"');
    expect(content).not.toContain('admin123');
    expect(content).not.toContain('Guaranta@2026');
    expect(content).not.toContain('admin@guaranta.sp.gov.br');
  });

  it('Teste Segurança — ATENDENTE é bloqueado (403) em WhatsApp, IA admin, QuickReplies escrita, Auditoria e Cache-Control é no-store', async () => {
    const waConnect = await request(app)
      .post('/api/whatsapp/connect')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(waConnect.status).toBe(403);

    const waDisconnect = await request(app)
      .post('/api/whatsapp/disconnect')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(waDisconnect.status).toBe(403);

    const qrCreate = await request(app)
      .post('/api/settings/quick-replies')
      .set('Authorization', `Bearer ${atendenteToken}`)
      .send({ titulo: 'Hack', atalho: '/hack', conteudo: 'Teste' });
    expect(qrCreate.status).toBe(403);

    const audit = await request(app)
      .get('/api/settings/audit-logs')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(audit.status).toBe(403);

    const aiStatus = await request(app)
      .get('/api/ai/status')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(aiStatus.status).toBe(403);

    const convs = await request(app)
      .get('/api/conversations?category=ALL')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(convs.status).toBe(200);
    expect(convs.headers['cache-control']).toContain('no-store');
  });
});
