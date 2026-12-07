import type { DepartmentMetrics, PettyCashRequest } from '../../types/pettycash.ts';

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function isValidIndonesianWhatsAppPhone(raw: string): boolean {
  const normalized = normalizeWhatsAppPhone(raw);
  return /^62\d{8,13}$/.test(normalized);
}

export function buildWhatsAppDeepLink(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildRequestWhatsAppMessage(params: {
  eventType: 'new_request' | 'decision';
  request: PettyCashRequest;
  departmentName: string;
  companyName?: string;
}): string {
  const { eventType, request, departmentName, companyName = 'KasKu' } = params;
  const amountText = `Rp ${request.amount.toLocaleString('id-ID')}`;
  const header =
    eventType === 'new_request'
      ? `*[${companyName}] Pengajuan Petty Cash Baru*`
      : request.status === 'approved'
      ? `*[${companyName}] Petty Cash DISETUJUI Direktur*`
      : `*[${companyName}] Petty Cash DITOLAK Direktur*`;

  const lines = [
    header,
    `No. Pengajuan: ${request.requestNumber}`,
    `Unit / Divisi: ${departmentName}`,
    `Pemohon: ${request.requesterName}`,
    `Keperluan: ${request.title}`,
    `Kategori: ${request.category}${request.vehiclePlate ? ` (${request.vehiclePlate})` : ''}`,
    `Nominal: ${amountText}`,
    `Ref. Bukti: ${request.receiptRef || '-'}`,
  ];

  if (eventType === 'decision' && request.approval.note) {
    lines.push(`Catatan Direktur: ${request.approval.note}`);
  }
  if (eventType === 'new_request') {
    lines.push(`Mohon review & persetujuan Direktur di dashboard ${companyName}.`);
  }
  return lines.join('\n');
}

export function buildLowBalanceWhatsAppMessage(
  metrics: DepartmentMetrics[],
  companyName = 'KasKu'
): string {
  const lowDepts = metrics.filter(
    (m) => m.department.active !== false && m.healthStatus !== 'normal'
  );
  if (lowDepts.length === 0) {
    return `*[${companyName}] Status Kas Aman*\nSeluruh saldo kas kecil operasional saat ini berada di atas batas aman.`;
  }
  const lines = [
    `*[${companyName}] Peringatan Saldo Kas Menipis*`,
    ...lowDepts.map(
      (m) =>
        `• ${m.department.code} (${m.department.name}): Tersedia Rp ${m.availableBalance.toLocaleString('id-ID')} (Batas aman Rp ${m.department.lowBalanceThreshold.toLocaleString('id-ID')})`
    ),
    'Mohon otorisasi Top-Up saldo dari Direktur.',
  ];
  return lines.join('\n');
}
