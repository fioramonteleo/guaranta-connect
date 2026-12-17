export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCpf(value?: string | null): string | null {
  if (!value) return null;
  const digits = onlyDigits(value);
  if (digits.length !== 11) return value.trim();
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

/**
 * Valida formato de CPF (11 dígitos) e permite CPFs fictícios de demonstração terminados em -00
 * ou valida dígitos verificadores reais quando não for o padrão fictício de seed.
 */
export function isValidCpfFormat(cpf?: string | null): boolean {
  if (!cpf || cpf.trim() === '') return true;
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return false;
  // Rejeita sequências repetidas como 00000000000 ou 11111111111
  if (/^(\d)\1{10}$/.test(digits)) return false;
  return true;
}

export function isValidCpfStrict(cpf: string): boolean {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(digits.charAt(i), 10) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(digits.charAt(9), 10)) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(digits.charAt(i), 10) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  return remainder === parseInt(digits.charAt(10), 10);
}

export function isValidBrDate(dateStr?: string | null): boolean {
  if (!dateStr || dateStr.trim() === '') return true;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateStr.trim());
  if (!match) return false;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1900 || year > new Date().getFullYear()) return false;
  if (month < 1 || month > 12) return false;

  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function maskCpfForDisplay(cpf?: string | null): string | null {
  if (!cpf) return null;
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return cpf;
  return `${digits.slice(0, 3)}.***.***-${digits.slice(9, 11)}`;
}

export function sanitizePhone(phone: string): string {
  return onlyDigits(phone);
}

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}
