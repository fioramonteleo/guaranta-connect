import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Iniciando seed idempotente do Guarantã Connect...');

  // 1. Backfill de username para usuários antigos sem username (preserva dados existentes)
  const legacyUsers = await prisma.user.findMany({ where: { username: null } });
  for (const u of legacyUsers) {
    if (u.email === 'admin@guaranta.sp.gov.br') {
      const existsAdmin = await prisma.user.findUnique({ where: { username: 'admin' } });
      if (!existsAdmin) {
        const initialAdminHash = await bcrypt.hash('admin123', 10);
        await prisma.user.update({
          where: { id: u.id },
          data: { username: 'admin', senha_hash: initialAdminHash },
        });
        console.log('====================================================');
        console.log('Administrador inicial migrado:');
        console.log('  Usuário: admin');
        console.log('  Senha:   admin123');
        console.log('====================================================');
      }
    } else if (u.email === 'atendimento@guaranta.sp.gov.br') {
      const existsAtend = await prisma.user.findUnique({ where: { username: 'atendimento' } });
      if (!existsAtend) {
        const initialAtendHash = await bcrypt.hash('atendente123', 10);
        await prisma.user.update({
          where: { id: u.id },
          data: { username: 'atendimento', senha_hash: initialAtendHash },
        });
      }
    } else {
      const derived = (u.email?.split('@')[0] || `user_${u.id.slice(0, 6)}`).toLowerCase();
      await prisma.user.update({
        where: { id: u.id },
        data: { username: derived },
      });
    }
  }

  // 2. Administrador inicial (somente cria se não existir; nunca redefine senha existente)
  let adminUser = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!adminUser) {
    const adminPasswordHash = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        nome: 'Administrador',
        username: 'admin',
        email: 'admin@guaranta.sp.gov.br',
        senha_hash: adminPasswordHash,
        perfil: 'ADMIN',
        ativo: true,
      },
    });
    console.log('====================================================');
    console.log('Administrador inicial criado com sucesso:');
    console.log('  Usuário: admin');
    console.log('  Senha:   admin123');
    console.log('====================================================');
  }

  // Usuário atendente padrão (cria somente se não existir)
  let atendenteUser = await prisma.user.findUnique({ where: { username: 'atendimento' } });
  if (!atendenteUser) {
    const atendenteHash = await bcrypt.hash('atendente123', 10);
    atendenteUser = await prisma.user.create({
      data: {
        nome: 'Servidor(a) de Atendimento',
        username: 'atendimento',
        email: 'atendimento@guaranta.sp.gov.br',
        senha_hash: atendenteHash,
        perfil: 'ATENDENTE',
        ativo: true,
      },
    });
  }

  // 3. Categorias oficiais (incluindo CLT)
  const categoriesData = [
    {
      slug: 'FUNCIONARIO_PREFEITURA',
      nome: 'Funcionário',
      cor: 'blue',
      descricao: 'Servidores públicos ativos ou inativos do Município de Guarantã.',
    },
    {
      slug: 'CLT',
      nome: 'CLT',
      cor: 'indigo',
      descricao: 'Atendimentos relacionados a vínculo empregatício privado / CLT.',
    },
    {
      slug: 'CDHU',
      nome: 'CDHU',
      cor: 'amber',
      descricao: 'Atendimentos relacionados a parcelas e contas habitacionais da CDHU.',
    },
    {
      slug: 'OUTROS',
      nome: 'Outros',
      cor: 'gray',
      descricao: 'Atendimentos gerais ao cidadão, protocolos e informações municipais.',
    },
  ];

  const categoryMap: Record<string, string> = {};
  for (const cat of categoriesData) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { nome: cat.nome, cor: cat.cor, descricao: cat.descricao },
      create: cat,
    });
    categoryMap[cat.slug] = record.id;
  }

  // 4. Respostas rápidas configuráveis
  const quickReplies = [
    {
      titulo: 'Saudação inicial',
      atalho: '/saudacao',
      categoria: null,
      conteudo:
        'Olá! Bem-vindo(a) ao canal institucional de atendimento da Prefeitura Municipal de Guarantã. Como podemos auxiliar você hoje?',
    },
    {
      titulo: 'Solicitação de CPF',
      atalho: '/cpf',
      categoria: null,
      conteudo:
        'Para darmos continuidade ao seu atendimento e localizarmos o cadastro corretamente, poderia informar seu nome completo e número de CPF, por gentileza?',
    },
    {
      titulo: 'Encaminhamento ao RH',
      atalho: '/rh',
      categoria: 'FUNCIONARIO_PREFEITURA',
      conteudo:
        'Sua solicitação foi registrada. Para análise detalhada de folha de pagamento, férias ou registros funcionais, orientamos também o contato direto com o Departamento Pessoal / RH no Paço Municipal, de segunda a sexta-feira, das 08h às 11h e das 13h às 17h.',
    },
    {
      titulo: 'Orientação sobre CDHU',
      atalho: '/cdhu',
      categoria: 'CDHU',
      conteudo:
        'Para auxiliarmos na consulta ou emissão da segunda via da parcela CDHU, por favor confirme o número da sua conta habitacional, CPF do titular e data de nascimento.',
    },
    {
      titulo: 'Encaminhamento ao setor responsável',
      atalho: '/setor',
      categoria: 'OUTROS',
      conteudo:
        'Agradecemos o contato. Encaminharemos sua demanda ao setor responsável para verificação e retornaremos assim que houver posicionamento oficial.',
    },
  ];

  for (const qr of quickReplies) {
    await prisma.quickReply.upsert({
      where: { atalho: qr.atalho },
      update: { titulo: qr.titulo, categoria: qr.categoria, conteudo: qr.conteudo, ativo: true },
      create: qr,
    });
  }

  // 5. Seis contatos e conversas fictícias (preserva se já existirem)
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000);
  const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000);
  const daysAgo = (d: number, hourOffset = 0) =>
    new Date(now - d * 24 * 60 * 60 * 1000 + hourOffset * 60 * 60 * 1000);

  const seedConversations = [
    {
      contact: {
        nome: 'Maria Aparecida Oliveira',
        telefone: '5514991010001',
        categoria: 'CDHU',
        categoryId: categoryMap['CDHU'],
        cpf: null,
        numeroConta: null,
        dataNascimento: null,
        matricula: null,
        setor: null,
        observacoes: null,
      },
      conversation: {
        status: 'ABERTO',
        unreadCount: 2,
        assignedUserId: atendenteUser.id,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-maria-1',
          conteudo:
            'Bom dia, gostaria de consultar minha conta da CDHU. Meu número da conta é 12345678, meu CPF é 123.456.789-00 e minha data de nascimento é 15/04/1980. Gostaria de saber como faço para emitir a segunda via.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: minsAgo(25),
        },
        {
          whatsappMessageId: 'seed-msg-maria-2',
          conteudo:
            'Bom dia, Sra. Maria Aparecida! Recebemos os seus dados aqui na central de atendimento do Município de Guarantã. Vamos verificar a situação da sua parcela habitacional junto ao setor de habitação.',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: minsAgo(18),
        },
        {
          whatsappMessageId: 'seed-msg-maria-3',
          conteudo:
            'Muito obrigada! Aguardo o retorno para saber se já consigo retirar o boleto da segunda via esta semana.',
          direcao: 'INBOUND',
          status: 'DELIVERED',
          timestamp: minsAgo(6),
        },
      ],
    },
    {
      contact: {
        nome: 'José Roberto Santos',
        telefone: '5514991010002',
        categoria: 'CDHU',
        categoryId: categoryMap['CDHU'],
        cpf: '987.654.321-00',
        numeroConta: '87654321',
        dataNascimento: '22/09/1975',
        matricula: null,
        setor: null,
        observacoes: 'Parcela em aberto. Cidadão solicitou conferência para emissão de segunda via.',
      },
      conversation: {
        status: 'EM_ATENDIMENTO',
        unreadCount: 1,
        assignedUserId: atendenteUser.id,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-jose-1',
          conteudo:
            'Boa tarde, estou precisando consultar minha parcela. Minha conta é 87654321, meu CPF 987.654.321-00 e nasci em 22/09/1975.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: hoursAgo(3),
        },
        {
          whatsappMessageId: 'seed-msg-jose-2',
          conteudo:
            'Boa tarde, Sr. José Roberto. Seus dados foram conferidos em nosso atendimento. A solicitação de conferência da parcela foi encaminhada para emissão.',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: hoursAgo(2.5),
        },
        {
          whatsappMessageId: 'seed-msg-jose-3',
          conteudo:
            'Perfeito, quando o boleto estiver disponível posso retirar presencialmente na Prefeitura ou vocês enviam por aqui?',
          direcao: 'INBOUND',
          status: 'DELIVERED',
          timestamp: minsAgo(42),
        },
      ],
    },
    {
      contact: {
        nome: 'Ana Paula Ferreira',
        telefone: '5514991010003',
        categoria: 'FUNCIONARIO_PREFEITURA',
        categoryId: categoryMap['FUNCIONARIO_PREFEITURA'],
        cpf: '321.654.987-00',
        numeroConta: null,
        dataNascimento: null,
        matricula: '2045',
        setor: 'Secretaria Municipal de Educação',
        observacoes: 'Servidora solicitou esclarecimento sobre descontos no demonstrativo de pagamento.',
      },
      conversation: {
        status: 'EM_ATENDIMENTO',
        unreadCount: 1,
        assignedUserId: adminUser.id,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-ana-1',
          conteudo:
            'Olá, sou a Ana Paula Ferreira, matrícula 2045, da Secretaria de Educação. Gostaria de tirar uma dúvida sobre a folha de pagamento deste mês.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: hoursAgo(5),
        },
        {
          whatsappMessageId: 'seed-msg-ana-2',
          conteudo:
            'Olá, Ana Paula! Em que podemos auxiliar em relação ao seu demonstrativo de pagamento?',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: hoursAgo(4.7),
        },
        {
          whatsappMessageId: 'seed-msg-ana-3',
          conteudo:
            'Notei um desconto referente a consignado que já deveria ter sido encerrado na competência anterior. Como faço para solicitar a conferência pelo Departamento Pessoal?',
          direcao: 'INBOUND',
          status: 'DELIVERED',
          timestamp: hoursAgo(1.2),
        },
      ],
    },
    {
      contact: {
        nome: 'Carlos Eduardo Martins',
        telefone: '5514991010004',
        categoria: 'FUNCIONARIO_PREFEITURA',
        categoryId: categoryMap['FUNCIONARIO_PREFEITURA'],
        cpf: '456.123.789-00',
        numeroConta: null,
        dataNascimento: null,
        matricula: '1892',
        setor: 'Secretaria Municipal de Obras e Serviços',
        observacoes: 'Consulta sobre período aquisitivo de férias e agendamento junto ao RH.',
      },
      conversation: {
        status: 'AGUARDANDO_RETORNO',
        unreadCount: 0,
        assignedUserId: adminUser.id,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-carlos-1',
          conteudo:
            'Bom dia! Aqui é o Carlos Eduardo da Secretaria de Obras, matrícula 1892. Gostaria de confirmar meu período aquisitivo de férias junto ao Departamento Pessoal.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: daysAgo(1, 1),
        },
        {
          whatsappMessageId: 'seed-msg-carlos-2',
          conteudo:
            'Bom dia, Carlos Eduardo! Encaminhamos sua consulta ao setor de Recursos Humanos para levantamento do saldo de férias. Assim que recebermos o retorno formal, avisaremos por aqui.',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: daysAgo(1, 2),
        },
        {
          whatsappMessageId: 'seed-msg-carlos-3',
          conteudo: 'Certo, fico no aguardo. Obrigado pela atenção.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: daysAgo(1, 2.5),
        },
      ],
    },
    {
      contact: {
        nome: 'Ricardo Almeida',
        telefone: '5514991010005',
        categoria: 'OUTROS',
        categoryId: categoryMap['OUTROS'],
        cpf: null,
        numeroConta: null,
        dataNascimento: null,
        matricula: null,
        setor: null,
        observacoes: 'Cidadão buscou informações sobre horário de atendimento do setor de Tributação.',
      },
      conversation: {
        status: 'RESOLVIDO',
        unreadCount: 0,
        assignedUserId: atendenteUser.id,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-ricardo-1',
          conteudo:
            'Boa tarde, gostaria de saber qual é o horário de funcionamento do setor de Tributação e IPTU da Prefeitura de Guarantã.',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: daysAgo(1, -2),
        },
        {
          whatsappMessageId: 'seed-msg-ricardo-2',
          conteudo:
            'Boa tarde, Sr. Ricardo! O atendimento presencial no Paço Municipal ocorre de segunda a sexta-feira, em horário comercial. Recomendamos comparecer portando documento oficial com foto e o carnê ou número de cadastro do imóvel.',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: daysAgo(1, -1.5),
        },
        {
          whatsappMessageId: 'seed-msg-ricardo-3',
          conteudo: 'Excelente, muito obrigado pela orientação!',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: daysAgo(1, -1),
        },
      ],
    },
    {
      contact: {
        nome: 'Patrícia Souza',
        telefone: '5514991010006',
        categoria: 'OUTROS',
        categoryId: categoryMap['OUTROS'],
        cpf: null,
        numeroConta: null,
        dataNascimento: null,
        matricula: null,
        setor: null,
        observacoes: 'Solicitou orientação sobre abertura de protocolo e encaminhamento ao setor de Meio Ambiente.',
      },
      conversation: {
        status: 'ABERTO',
        unreadCount: 1,
        assignedUserId: null,
      },
      messages: [
        {
          whatsappMessageId: 'seed-msg-patricia-1',
          conteudo:
            'Olá, boa tarde! Preciso abrir um protocolo referente à poda de árvore em frente à minha residência. Como devo proceder para encaminhar ao departamento responsável?',
          direcao: 'INBOUND',
          status: 'READ',
          timestamp: daysAgo(2, 3),
        },
        {
          whatsappMessageId: 'seed-msg-patricia-2',
          conteudo:
            'Olá, Sra. Patrícia! Para solicitações de poda, é necessário registrar o protocolo junto ao setor de Protocolo Geral da Prefeitura, informando o endereço completo do imóvel para vistoria do departamento responsável.',
          direcao: 'OUTBOUND',
          status: 'READ',
          timestamp: daysAgo(2, 3.5),
        },
        {
          whatsappMessageId: 'seed-msg-patricia-3',
          conteudo:
            'Entendi. Preciso levar algum comprovante de residência além do RG para abrir o protocolo?',
          direcao: 'INBOUND',
          status: 'DELIVERED',
          timestamp: hoursAgo(6),
        },
      ],
    },
  ];

  for (const item of seedConversations) {
    const contact = await prisma.contact.upsert({
      where: { telefone: item.contact.telefone },
      update: {},
      create: item.contact,
    });

    const lastTimestamp = item.messages[item.messages.length - 1].timestamp;

    const conversation = await prisma.conversation.upsert({
      where: { contactId: contact.id },
      update: {},
      create: {
        contactId: contact.id,
        status: item.conversation.status,
        unreadCount: item.conversation.unreadCount,
        assignedUserId: item.conversation.assignedUserId,
        lastMessageAt: lastTimestamp,
      },
    });

    for (const msg of item.messages) {
      await prisma.message.upsert({
        where: { whatsappMessageId: msg.whatsappMessageId },
        update: {},
        create: {
          conversationId: conversation.id,
          whatsappMessageId: msg.whatsappMessageId,
          conteudo: msg.conteudo,
          tipo: 'TEXT',
          direcao: msg.direcao,
          status: msg.status,
          timestamp: msg.timestamp,
        },
      });
    }
  }

  console.log('Seed concluído com sucesso! Dados preservados e atualizados.');
}

main()
  .catch((e) => {
    console.error('Erro ao executar seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
