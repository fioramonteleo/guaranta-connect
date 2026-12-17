import { z } from 'zod';
import { isValidBrDate, isValidCpfFormat } from '../utils/validation';

export const categoryEnum = z.enum([
  'FUNCIONARIO_PREFEITURA',
  'CLT',
  'CDHU',
  'OUTROS',
]);

export const userRoleEnum = z.enum(['ADMIN', 'ATENDENTE']);

export const conversationStatusEnum = z.enum([
  'ABERTO',
  'EM_ATENDIMENTO',
  'AGUARDANDO_RETORNO',
  'RESOLVIDO',
  'ARQUIVADO',
]);

export const loginSchema = z
  .object({
    username: z.string().trim().min(2, 'Informe o nome de usuário.').max(80).optional(),
    email: z.string().trim().min(2).max(120).optional(),
    senha: z.string().min(4, 'Informe sua senha.').optional(),
    password: z.string().min(4, 'Informe sua senha.').optional(),
  })
  .refine((data) => Boolean(data.username || data.email), {
    message: 'Informe o usuário.',
    path: ['username'],
  })
  .refine((data) => Boolean(data.senha || data.password), {
    message: 'Informe a senha.',
    path: ['senha'],
  });

export const createUserSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome completo.').max(120),
  username: z
    .string()
    .trim()
    .min(3, 'O nome de usuário deve ter ao menos 3 caracteres.')
    .max(40)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'O usuário deve conter apenas letras, números, ponto, hífen ou underline.'
    ),
  senha: z.string().min(6, 'A senha deve possuir ao menos 6 caracteres.').max(100),
  perfil: userRoleEnum.default('ATENDENTE'),
});

export const updateUserSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome completo.').max(120).optional(),
  username: z
    .string()
    .trim()
    .min(3, 'O nome de usuário deve ter ao menos 3 caracteres.')
    .max(40)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'O usuário deve conter apenas letras, números, ponto, hífen ou underline.'
    )
    .optional(),
  senha: z.string().min(6, 'A senha deve possuir ao menos 6 caracteres.').max(100).optional(),
  perfil: userRoleEnum.optional(),
  ativo: z.boolean().optional(),
});

export const createContactSchema = z.object({
  nome: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres.').max(120),
  telefone: z.string().min(8, 'Informe um telefone válido.').max(25),
  categoria: categoryEnum.optional().default('OUTROS'),
  categorias: z.array(categoryEnum).min(1).optional(),
  cpf: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidCpfFormat(v), 'CPF inválido. Utilize o formato 000.000.000-00.'),
  numeroConta: z.string().max(40).nullable().optional(),
  dataNascimento: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidBrDate(v), 'Data de nascimento inválida. Utilize DD/MM/AAAA.'),
  matricula: z.string().max(40).nullable().optional(),
  setor: z.string().max(120).nullable().optional(),
  observacoes: z.string().max(2000).nullable().optional(),
});

export const updateContactSchema = z.object({
  nome: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres.').max(120).optional(),
  telefone: z.string().min(8, 'Telefone inválido.').max(25).optional(),
  categoria: categoryEnum.optional(),
  categorias: z.array(categoryEnum).min(1).optional(),
  cpf: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidCpfFormat(v), 'CPF inválido. Utilize o formato 000.000.000-00.'),
  numeroConta: z.string().max(40).nullable().optional(),
  dataNascimento: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidBrDate(v), 'Data de nascimento inválida. Utilize DD/MM/AAAA.'),
  matricula: z.string().max(40).nullable().optional(),
  setor: z.string().max(120).nullable().optional(),
  observacoes: z.string().max(2000).nullable().optional(),
});

export const updateCategorySchema = z
  .object({
    categoria: categoryEnum.optional(),
    categorias: z.array(categoryEnum).min(1, 'Selecione ao menos uma categoria.').optional(),
  })
  .refine((data) => Boolean(data.categoria || (data.categorias && data.categorias.length > 0)), {
    message: 'Informe ao menos uma categoria.',
  });

export const updateConversationStatusSchema = z.object({
  status: conversationStatusEnum,
});

export const sendMessageSchema = z.object({
  conteudo: z.string().trim().min(1, 'A mensagem não pode estar vazia.').max(4000),
  clientMessageId: z.string().max(100).optional(),
});

export const suggestReplySchema = z.object({
  conversationId: z.string().min(1, 'conversationId é obrigatório.'),
});

export const extractContactDataSchema = z.object({
  conversationId: z.string().min(1, 'conversationId é obrigatório.'),
});

export const extractedContactResultSchema = z.object({
  numero_conta: z.string().nullable().optional().default(null),
  cpf: z.string().nullable().optional().default(null),
  data_nascimento: z.string().nullable().optional().default(null),
  observacoes: z.string().nullable().optional().default(null),
  conflitos: z.array(z.string()).optional().default([]),
});

export const aiAutoAnalysisResultSchema = z.object({
  category: z.string().trim().min(1),
  numero_conta: z.string().nullable().optional().default(null),
  cpf: z.string().nullable().optional().default(null),
  data_nascimento: z.string().nullable().optional().default(null),
});

export const quickReplySchema = z.object({
  titulo: z.string().min(2).max(80),
  atalho: z
    .string()
    .min(2)
    .max(30)
    .regex(/^\/[a-z0-9_-]+$/i, 'O atalho deve iniciar com / e conter apenas letras, números, - ou _.'),
  categoria: categoryEnum.nullable().optional(),
  conteudo: z.string().min(3).max(2000),
});
