import http from 'http';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { socketManager } from '../src/sockets/socketManager';
import { handleIncomingWhatsAppMessage } from '../src/services/messageService';
import { geminiService } from '../src/ai/geminiService';

const app = createApp();
let server: http.Server;
let port: number;
let adminToken: string;
let atendenteToken: string;
let createdContactId: string | null = null;

describe('Guarantã Connect — API, Banco SQLite, Segurança, IA e Socket.IO', () => {
  beforeAll(async () => {
    await prisma.$connect();
    await prisma.contact.deleteMany({ where: { telefone: '5514998887766' } });
    server = http.createServer(app);
    socketManager.init(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 4099;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (createdContactId) {
      await prisma.contact.deleteMany({ where: { id: createdContactId } });
    }
    await prisma.message.deleteMany({
      where: { whatsappMessageId: { startsWith: 'test-wa-' } },
    });
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('inicializa o backend e responde em /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('guaranta-connect-backend');
  });

  it('bloqueia acesso não autenticado às rotas privadas', async () => {
    const res = await request(app).get('/api/conversations');
    expect(res.status).toBe(401);
  });

  it('rejeita login com credenciais inválidas', async () => {
    const res = await request(app).post('/api/auth/login').send({
      username: 'admin',
      senha: 'senha-errada-123',
    });
    expect(res.status).toBe(401);
  });

  it('autentica usuário ADMIN e ATENDENTE corretamente', async () => {
    const resAdmin = await request(app).post('/api/auth/login').send({
      username: 'admin',
      senha: 'admin123',
    });
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.body.user.perfil).toBe('ADMIN');
    expect(resAdmin.body.token).toBeTruthy();
    adminToken = resAdmin.body.token;

    const resAtendente = await request(app).post('/api/auth/login').send({
      username: 'atendimento',
      senha: 'atendente123',
    });
    expect(resAtendente.status).toBe(200);
    expect(resAtendente.body.user.perfil).toBe('ATENDENTE');
    atendenteToken = resAtendente.body.token;
  });

  it('aplica autorização por perfil (ATENDENTE não pode acionar backup ADMIN)', async () => {
    const res = await request(app)
      .post('/api/settings/backup')
      .set('Authorization', `Bearer ${atendenteToken}`);
    expect(res.status).toBe(403);
  });

  it('carrega as 6 conversas do seed e indicadores reais do SQLite', async () => {
    const res = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.conversations.length).toBeGreaterThanOrEqual(6);
    expect(res.body.indicators.total).toBeGreaterThanOrEqual(6);
  });

  it('filtra conversas por categoria (CDHU, FUNCIONARIO_PREFEITURA, OUTROS)', async () => {
    const resCdhu = await request(app)
      .get('/api/conversations?categoria=CDHU')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resCdhu.status).toBe(200);
    expect(resCdhu.body.conversations.length).toBeGreaterThanOrEqual(2);
    for (const c of resCdhu.body.conversations) {
      expect(c.contact.categoria).toBe('CDHU');
    }

    const resFunc = await request(app)
      .get('/api/conversations?categoria=FUNCIONARIO_PREFEITURA')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resFunc.status).toBe(200);
    expect(resFunc.body.conversations.length).toBeGreaterThanOrEqual(2);
  });

  it('pesquisa por nome, CPF e número da conta CDHU', async () => {
    const byName = await request(app)
      .get('/api/conversations?search=Maria%20Aparecida')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.conversations.some((c: { contact: { nome: string } }) => c.contact.nome.includes('Maria Aparecida'))).toBe(true);

    const byCpf = await request(app)
      .get('/api/conversations?search=987.654.321-00')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byCpf.status).toBe(200);
    expect(byCpf.body.conversations.some((c: { contact: { nome: string } }) => c.contact.nome.includes('José Roberto'))).toBe(true);

    const byAccount = await request(app)
      .get('/api/conversations?search=87654321')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byAccount.status).toBe(200);
    expect(byAccount.body.conversations.some((c: { contact: { numeroConta: string } }) => c.contact.numeroConta === '87654321')).toBe(true);
  });

  it('cria contato, atualiza dados, altera categoria e rejeita CPF/data inválidos', async () => {
    const created = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nome: 'Contato Teste Automatizado',
        telefone: '5514998887766',
        categoria: 'OUTROS',
      });
    expect(created.status).toBe(201);
    createdContactId = created.body.contact.id;

    // Rejeita CPF inválido
    const badCpf = await request(app)
      .put(`/api/contacts/${createdContactId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cpf: '111.111.111-11' });
    expect(badCpf.status).toBe(400);

    // Rejeita data inválida
    const badDate = await request(app)
      .put(`/api/contacts/${createdContactId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dataNascimento: '31/02/1990' });
    expect(badDate.status).toBe(400);

    // Altera categoria para CDHU
    const catChange = await request(app)
      .patch(`/api/contacts/${createdContactId}/category`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ categoria: 'CDHU' });
    expect(catChange.status).toBe(200);
    expect(catChange.body.contact.categoria).toBe('CDHU');

    // Atualiza campos CDHU
    const updated = await request(app)
      .put(`/api/contacts/${createdContactId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        numeroConta: '55443322',
        cpf: '234.567.890-12',
        dataNascimento: '10/05/1985',
        observacoes: 'Parcela verificada em teste automatizado.',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.contact.numeroConta).toBe('55443322');
    expect(updated.body.contact.cpf).toBe('234.567.890-12');
  });

  it('envia, recebe e previne duplicação de mensagens', async () => {
    const convs = await request(app)
      .get('/api/conversations?search=Contato%20Teste%20Automatizado')
      .set('Authorization', `Bearer ${adminToken}`);
    const conversationId = convs.body.conversations[0].id;

    // Envio de mensagem + prevenção de duplicação via clientMessageId
    const clientMessageId = 'test-wa-out-1';
    const send1 = await request(app)
      .post(`/api/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ conteudo: 'Mensagem de teste institucional', clientMessageId });
    expect(send1.status).toBe(201);

    const send2 = await request(app)
      .post(`/api/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ conteudo: 'Mensagem de teste institucional', clientMessageId });
    expect(send2.status).toBe(201);
    expect(send2.body.message.id).toBe(send1.body.message.id);

    // Recebimento de mensagem + prevenção de duplicação via whatsappMessageId
    const incoming1 = await handleIncomingWhatsAppMessage({
      whatsappMessageId: 'test-wa-in-1',
      phone: '5514998887766',
      whatsappJid: '5514998887766@s.whatsapp.net',
      pushName: 'Contato Teste Automatizado',
      content: 'Resposta recebida do cidadão no teste.',
      timestamp: new Date(),
    });
    const incoming2 = await handleIncomingWhatsAppMessage({
      whatsappMessageId: 'test-wa-in-1',
      phone: '5514998887766',
      whatsappJid: '5514998887766@s.whatsapp.net',
      pushName: 'Contato Teste Automatizado',
      content: 'Resposta recebida do cidadão no teste.',
      timestamp: new Date(),
    });
    expect(incoming1?.id).toBeTruthy();
    expect(incoming2?.id).toBe(incoming1?.id);

    const hist = await request(app)
      .get(`/api/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hist.status).toBe(200);
    expect(hist.body.messages.length).toBe(2);
  });

  it('gera sugestão de resposta e extração estruturada via IA (com fallback controlado)', async () => {
    const convs = await request(app)
      .get('/api/conversations?search=Maria%20Aparecida')
      .set('Authorization', `Bearer ${adminToken}`);
    const mariaConvId = convs.body.conversations[0].id;

    const suggestSpy = vi
      .spyOn(geminiService, 'suggestReply')
      .mockResolvedValueOnce(
        'Bom dia, Sra. Maria Aparecida! Estamos verificando sua solicitação referente à parcela CDHU e retornaremos em breve.'
      );

    const resSuggest = await request(app)
      .post('/api/ai/suggest-reply')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ conversationId: mariaConvId });
    expect(resSuggest.status).toBe(200);
    expect(resSuggest.body.suggestion).toContain('Maria Aparecida');
    suggestSpy.mockRestore();

    const extractSpy = vi
      .spyOn(geminiService, 'extractContactData')
      .mockResolvedValueOnce({
        numero_conta: '12345678',
        cpf: '123.456.789-00',
        data_nascimento: '15/04/1980',
        observacoes: 'Cidadã solicita informações sobre segunda via da parcela CDHU.',
        conflitos: [],
      });

    const resExtract = await request(app)
      .post('/api/ai/extract-contact-data')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ conversationId: mariaConvId });
    expect(resExtract.status).toBe(200);
    expect(resExtract.body.extracted.numero_conta).toBe('12345678');
    expect(resExtract.body.extracted.cpf).toBe('123.456.789-00');
    expect(resExtract.body.extracted.data_nascimento).toBe('15/04/1980');
    extractSpy.mockRestore();
  });

  it('autentica conexão Socket.IO e rejeita conexões sem token', async () => {
    // Rejeita sem token
    const unauthErr = await new Promise<Error | null>((resolve) => {
      const client = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        reconnection: false,
      });
      client.on('connect_error', (err) => {
        client.close();
        resolve(err);
      });
      client.on('connect', () => {
        client.close();
        resolve(null);
      });
    });
    expect(unauthErr).not.toBeNull();

    // Aceita com token válido
    const connected = await new Promise<boolean>((resolve) => {
      const client = ioClient(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        auth: { token: adminToken },
        reconnection: false,
      });
      client.on('connect', () => {
        client.close();
        resolve(true);
      });
      client.on('connect_error', () => {
        client.close();
        resolve(false);
      });
    });
    expect(connected).toBe(true);
  });
});
