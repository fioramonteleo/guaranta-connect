import { Response, NextFunction } from 'express';
import { whatsappService } from '../whatsapp/baileysService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';

export async function getWhatsAppStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = whatsappService.getStatus();
    // Nunca expõe QR Code para usuários que não são ADMIN
    if (req.user?.perfil !== 'ADMIN') {
      res.json({ ...status, qrCode: null });
      return;
    }
    res.json(status);
  } catch (err) {
    next(err);
  }
}

export async function connectWhatsApp(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    void whatsappService.connect();
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'WHATSAPP_CONNECT',
      entidade: 'WhatsApp',
      detalhes: 'Solicitação de conexão iniciada',
      ip: req.ip,
    });
    res.json({
      ok: true,
      message: 'Inicialização da conexão WhatsApp solicitada.',
      status: whatsappService.getStatus(),
    });
  } catch (err) {
    next(err);
  }
}

export async function disconnectWhatsApp(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clearSession = req.body?.clearSession !== false;
    await whatsappService.disconnect(clearSession);
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'WHATSAPP_DISCONNECT',
      entidade: 'WhatsApp',
      detalhes: clearSession ? 'Desconectado e sessão limpa' : 'Desconectado mantendo sessão',
      ip: req.ip,
    });
    res.json({
      ok: true,
      message: 'Conexão WhatsApp encerrada.',
      status: whatsappService.getStatus(),
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshWhatsAppQr(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    void whatsappService.refreshQr();
    await recordAuditLog({
      userId: req.user?.id,
      acao: 'WHATSAPP_REFRESH_QR',
      entidade: 'WhatsApp',
      detalhes: 'Solicitação de novo QR Code',
      ip: req.ip,
    });
    res.json({
      ok: true,
      message: 'Atualização de QR Code iniciada.',
      status: whatsappService.getStatus(),
    });
  } catch (err) {
    next(err);
  }
}
