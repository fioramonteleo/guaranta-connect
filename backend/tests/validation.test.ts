import { describe, it, expect } from 'vitest';
import {
  formatCpf,
  isValidBrDate,
  isValidCpfFormat,
  isValidCpfStrict,
  maskCpfForDisplay,
  sanitizePhone,
} from '../src/utils/validation';

describe('Validações de CPF, Data e Telefone', () => {
  it('valida formatos de CPF corretamente', () => {
    expect(isValidCpfFormat('123.456.789-00')).toBe(true);
    expect(isValidCpfFormat('98765432100')).toBe(true);
    expect(isValidCpfFormat('111.111.111-11')).toBe(false);
    expect(isValidCpfFormat('123.456')).toBe(false);
    expect(isValidCpfFormat('')).toBe(true);
  });

  it('valida dígitos verificadores no modo estrito', () => {
    expect(isValidCpfStrict('52998224725')).toBe(true);
    expect(isValidCpfStrict('12345678900')).toBe(false);
  });

  it('formata e mascara CPF corretamente (LGPD)', () => {
    expect(formatCpf('12345678900')).toBe('123.456.789-00');
    expect(maskCpfForDisplay('123.456.789-00')).toBe('123.***.***-00');
  });

  it('valida datas no formato brasileiro DD/MM/AAAA', () => {
    expect(isValidBrDate('15/04/1980')).toBe(true);
    expect(isValidBrDate('29/02/2020')).toBe(true);
    expect(isValidBrDate('31/02/1990')).toBe(false);
    expect(isValidBrDate('1980-04-15')).toBe(false);
    expect(isValidBrDate('99/99/1999')).toBe(false);
    expect(isValidBrDate('')).toBe(true);
  });

  it('higieniza telefone removendo caracteres não numéricos', () => {
    expect(sanitizePhone('+55 (14) 99101-0001')).toBe('5514991010001');
  });
});
