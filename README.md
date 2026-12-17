# Guarantã Connect

**Plataforma Institucional de Gestão e Atendimento via WhatsApp — Município de Guarantã – SP**

O **Guarantã Connect** é uma central interna de atendimento via WhatsApp desenvolvida especificamente para servidores públicos do Município de Guarantã – SP. Com interface moderna em três colunas inspirada no **49Chat**, o sistema permite acompanhar conversas em tempo real, classificar cidadãos e servidores (`Funcionário Prefeitura`, `CDHU`, `Outros`), consultar históricos persistidos em SQLite, preencher dados cadastrais com auxílio de Inteligência Artificial (Google Gemini) e gerenciar a conexão com o WhatsApp de forma segura e persistente.

---

## Requisitos de Instalação

- **Node.js** 18+ (testado com Node.js 22+ / 26)
- **npm** 9+
- **Git** (opcional, para versionamento e deploy)
- Conta no **Google AI Studio** para a chave da API Gemini (opcional para rodar o chat; obrigatória para recursos de IA)
- Aparelho com **WhatsApp** para pareamento via QR Code (opcional para operar em modo demonstração local)

---

## Passo 1 — Configuração da IA (Google Gemini)

1. Acesse o **Google AI Studio**: https://aistudio.google.com/app/apikey
2. Faça login com sua conta Google e clique em **Create API Key** (Criar chave de API).
3. Copie a chave gerada.
4. No projeto, abra (ou crie a partir de `backend/.env.example`) o arquivo `backend/.env`.
5. Insira a chave na variável `GEMINI_API_KEY`:

```env
GEMINI_API_KEY="sua-chave-aqui"
GEMINI_MODEL="gemini-2.5-flash"
```

> **Importante:** Nunca coloque a chave da API Gemini no frontend ou em variáveis `NEXT_PUBLIC_*`. Ela permanece isolada exclusivamente no backend. Caso o modelo `gemini-2.5-flash` não esteja habilitado para novas contas no Google AI Studio, o backend realiza fallback automático para `gemini-3.5-flash-lite` (ou você pode definir `GEMINI_MODEL="gemini-3.5-flash-lite"` diretamente no `.env`).

6. Para testar a conexão real com a API:
   - Acesse o sistema no navegador.
   - Clique no ícone **Configurações** na barra lateral esquerda.
   - Na seção **INTELIGÊNCIA ARTIFICIAL**, clique em **Testar conexão**.
   - O sistema realizará uma requisição real à API Gemini e exibirá o status de sucesso (com latência) ou a mensagem segura de erro.

---

## Passo 2 — Inicialização

No diretório raiz do projeto, execute os comandos abaixo:

```bash
# 1. Instalar dependências da raiz, backend e frontend
npm run install:all

# 2. Gerar Prisma Client, criar tabelas no SQLite e executar o seed inicial (6 conversas)
npm run setup

# 3. Iniciar backend (porta 4000) e frontend (porta 3000) simultaneamente
npm run dev
```

Após a inicialização, acesse no navegador:

- **Frontend (Central de Atendimento):** http://localhost:3000
- **Backend (API Health):** http://localhost:4000/api/health

### Credenciais iniciais de acesso (Seed)

| Perfil | Usuário | Senha inicial |
|---|---|---|
| Administrador | `admin` | `admin123` |
| Atendente | `atendimento` | `atendente123` |

> **Importante:** A tela de login inicia sempre com campos vazios (sem preenchimento automático). O seed cria o usuário `admin` apenas se ele ainda não existir e nunca redefine a senha de um administrador existente. Altere as senhas após o primeiro acesso na página `/admin`.

---

## Passo 3 — Conexão WhatsApp

1. No menu lateral esquerdo do Guarantã Connect, clique em **Conexão WhatsApp**.
2. Clique no botão **Conectar**.
3. Aguarde a geração do **QR Code** em tempo real (via Socket.IO).
4. No celular com a conta institucional do WhatsApp, abra **WhatsApp → Aparelhos conectados → Conectar aparelho** e escaneie o QR Code exibido na tela.
5. Assim que autenticado, o QR Code será ocultado automaticamente e a tela passará a exibir o estado **Conectado**, o número vinculado e a data/horário da conexão.

### Persistência da sessão e troca de conta

- As credenciais da sessão são armazenadas localmente na pasta `backend/auth_info_baileys/` (nunca exposta ao frontend e ignorada pelo Git).
- Ao reiniciar o backend, o sistema identifica automaticamente a sessão local e reconecta sem exigir nova leitura de QR Code sempre que possível.
- Para **desconectar ou trocar de conta**, clique em **Desconectar** na página **Conexão WhatsApp** e confirme. Isso encerra a sessão no aparelho e remove os arquivos locais de autenticação para permitir novo pareamento.

---

## Estrutura de Pastas

```text
/guaranta-connect
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # Modelagem SQLite (User, Contact, Conversation, Message, Category, AiInteraction, QuickReply, AuditLog)
│   │   └── seed.ts              # Seed idempotente com 6 conversas fictícias, usuários e respostas rápidas
│   ├── src/
│   │   ├── ai/                  # Integração oficial @google/genai (sugestão e extração estruturada)
│   │   ├── config/              # Variáveis de ambiente e logger Pino com redação LGPD
│   │   ├── controllers/         # Controladores HTTP (Auth, Contacts, Conversations, AI, WhatsApp, Settings)
│   │   ├── database/            # Instância singleton do Prisma Client
│   │   ├── middlewares/         # Autenticação JWT/Cookie, RBAC, Rate Limit, tratamento centralizado de erros
│   │   ├── routes/              # Definição das rotas REST /api/*
│   │   ├── services/            # Regras de negócio e persistência/deduplicação de mensagens
│   │   ├── sockets/             # Servidor Socket.IO autenticado e controle de salas
│   │   ├── types/               # Tipagens TypeScript
│   │   ├── utils/               # Validações (CPF, datas), auditoria e backup SQLite
│   │   ├── validators/          # Schemas Zod
│   │   ├── whatsapp/            # Integração desacoplada com @whiskeysockets/baileys
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/                   # Testes automatizados Vitest + Supertest
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                 # Next.js App Router (/, /login, /whatsapp, /settings)
│   │   ├── components/          # Layout, Sidebar, Chat, Contacts, UI (ErrorBoundary)
│   │   ├── contexts/            # AuthContext e SocketContext
│   │   ├── services/            # Cliente Axios configurado
│   │   ├── types/               # Interfaces TypeScript compartilhadas
│   │   └── utils/               # Máscaras (CPF, data), formatação de telefone e categorias
│   ├── .env.example
│   └── package.json
├── package.json                 # Scripts unificados da raiz
├── .gitignore
└── README.md
```

---

## Variáveis de Ambiente

### Backend (`backend/.env`)

| Variável | Descrição | Exemplo |
|---|---|---|
| `PORT` | Porta HTTP/Socket.IO do backend | `4000` |
| `HOST` | Interface de escuta (use `127.0.0.1` ou IP da rede interna) | `127.0.0.1` |
| `NODE_ENV` | Ambiente de execução (`development` ou `production`) | `development` |
| `DATABASE_URL` | Caminho do banco SQLite | `file:./dev.db` |
| `JWT_SECRET` | Segredo para assinatura de tokens JWT | *(mínimo 32 caracteres)* |
| `JWT_EXPIRES_IN` | Tempo de expiração da sessão | `12h` |
| `COOKIE_NAME` | Nome do cookie HttpOnly de sessão | `guaranta_connect_session` |
| `CORS_ORIGIN` | Origens permitidas separadas por vírgula | `http://localhost:3000` |
| `GEMINI_API_KEY` | Chave oficial do Google AI Studio | *(secreta)* |
| `GEMINI_MODEL` | Modelo Gemini padrão | `gemini-2.5-flash` |
| `WHATSAPP_AUTH_DIR` | Pasta local da sessão Baileys | `auth_info_baileys` |
| `WHATSAPP_AUTO_INIT` | Iniciar Baileys automaticamente no boot | `false` |
| `LGPD_RETENTION_DAYS` | Política de retenção de dados em dias | `365` |
| `CRON_TIMEZONE` | Fuso horário da rotina automática de IA | `America/Sao_Paulo` |
| `AI_CRON_ENABLED` | Habilita o cron de 5 minutos da IA (`true`/`false`) | `true` |
| `AI_CRON_MAX_CONVERSATIONS` | Máximo de conversas analisadas por ciclo | `10` |
| `AI_CALL_TIMEOUT_MS` | Timeout por chamada ao Gemini (ms) | `20000` |

### Novas Funcionalidades (Evolução)

- **Interface Minimalista & Avatar Padrão:** Todos os contatos utilizam o componente `DefaultContactAvatar` (`#E5E7EB` + ícone `User` `#6B7280`), cabeçalho enxuto e card lateral fechado por padrão.
- **Área Administrativa (`/admin`):** Exclusiva para usuários `ADMIN` (protegida no frontend e no backend em `/api/users`), com criação, edição, ativação/desativação e exclusão de usuários.
- **Carregamento Controlado de Conversas:** Na tela inicial, selecione uma categoria (`Todos`, `Funcionário`, `CLT`, `CDHU`, `Outros`) e clique em **CARREGAR CONVERSAS** (`GET /api/conversations?category=...`).
- **IA Automática (Cron de 5 minutos):** Executa `*/5 * * * *` via `node-cron` analisando apenas conversas pendentes (`last_ai_checked_at` nulo ou anterior à `lastMessageAt`), classifica em `Funcionário`, `CLT`, `CDHU` ou `Outros` (respeitando classificações manuais), extrai `numero_conta`, `cpf` e `data_nascimento` sem nunca sobrescrever dados já cadastrados, registra divergências em `ContactDivergence` para revisão humana e sincroniza em tempo real via Socket.IO.

### Frontend (`frontend/.env.local`)

| Variável | Descrição | Exemplo |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | URL base do backend REST | `http://localhost:4000` |
| `NEXT_PUBLIC_SOCKET_URL` | URL do servidor Socket.IO | `http://localhost:4000` |

---

## Comandos Disponíveis (Raiz)

| Comando | Ação |
|---|---|
| `npm run install:all` | Instala dependências da raiz, backend e frontend |
| `npm run setup` | Gera Prisma Client, aplica schema SQLite e roda seed |
| `npm run db:migrate` | Executa migrations Prisma em desenvolvimento |
| `npm run db:seed` | Executa o seed idempotente (não duplica registros) |
| `npm run db:backup` | Cria backup timestampado do SQLite em `backend/backups/` |
| `npm run dev` | Inicia backend e frontend simultaneamente com logs identificados |
| `npm run dev:backend` | Inicia somente o backend |
| `npm run dev:frontend` | Inicia somente o frontend |
| `npm run build` | Compila TypeScript do backend e gera build de produção do frontend |
| `npm test` | Executa a suíte de testes automatizados (Vitest + Supertest) |

---

## Backup e Restauração do Banco SQLite

### Criar Backup
Execute na raiz do projeto (ou clique em **Gerar Backup SQLite** em *Configurações* como Administrador):

```bash
npm run db:backup
```

O arquivo será salvo em `backend/backups/guaranta-connect-backup-<data-hora>.db`.

### Restaurar Backup
1. Pare o servidor backend (`Ctrl + C`).
2. Copie o arquivo `.db` desejado de `backend/backups/` sobrescrevendo `backend/prisma/dev.db`.
3. Inicie novamente o sistema com `npm run dev`.

---

## Cuidados com a Sessão do WhatsApp e Implantação Institucional

- **Privacidade da sessão:** Nunca compartilhe ou faça commit da pasta `backend/auth_info_baileys/`. Quem tiver acesso a esses arquivos pode operar a conta conectada.
- **Rede autorizada:** Por padrão, o backend escuta em `127.0.0.1`. Em ambiente institucional (servidor interno da Prefeitura), configure `HOST` para o IP da intranet, utilize proxy reverso com HTTPS (Nginx/Caddy) e restrinja o acesso via firewall/VPN.
- **Integração Baileys:** O Baileys utiliza protocolo Web não oficial do WhatsApp. A camada de integração está isolada pela interface `IWhatsAppProvider` (`backend/src/whatsapp/whatsappProvider.ts`), permitindo migração futura transparente para a **WhatsApp Business Platform oficial** da Meta.
- **LGPD:** Senhas são armazenadas com hash bcrypt, sessões utilizam cookies `HttpOnly`, dados sensíveis são redigidos nos logs e operações administrativas ficam registradas na tabela `AuditLog`.

---

## Solução de Problemas Comuns

- **Erro "Servidor indisponível" no frontend:** Verifique se o backend está rodando na porta `4000` (`npm run dev:backend`) e se `NEXT_PUBLIC_API_URL` aponta para `http://localhost:4000`.
- **QR Code não aparece:** Confirme que o backend tem acesso à internet para conectar aos servidores do WhatsApp e clique em **Atualizar QR Code**.
- **Erro na IA Gemini (404 / 401):** Verifique se `GEMINI_API_KEY` está correta em `backend/.env` e reinicie o backend após alterar variáveis de ambiente. Use o botão **Testar conexão** em *Configurações* para diagnóstico.
- **Porta 3000 ou 4000 em uso:** Encerre processos Node antigos ou ajuste `PORT` em `backend/.env` e `NEXT_PUBLIC_API_URL` em `frontend/.env.local`.
