import fs from 'fs';
import path from 'path';
import { Settings } from '../models/Settings.js';
import { Agency } from '../models/Agency.js';
import { env } from '../config/env.js';
import { formatMoney } from '../utils/money.js';
import { numberToWords } from '../utils/numberToWords.js';

export function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const EXT_TO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

function resolveLogoSrc(logoUrl) {
  if (!logoUrl || typeof logoUrl !== 'string') return '';
  const trimmed = logoUrl.trim();
  if (!trimmed) return '';

  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }

  // Inline legacy /uploads/... files as data URIs so document.write() print windows always render them
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    try {
      const filename = path.basename(trimmed);
      const filePath = path.resolve(env.UPLOAD_DIR, filename);
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filename).toLowerCase();
        const mime = EXT_TO_MIME[ext] || 'image/png';
        const b64 = fs.readFileSync(filePath).toString('base64');
        return `data:${mime};base64,${b64}`;
      }
    } catch (_) {
      // Fallback below
    }
    return trimmed;
  }

  return '';
}

function buildBrandHeaderHtml(settings, { logoMaxHeight = 56, nameSize = 20 } = {}) {
  const companyName = settings.companyName || 'AeroDesk';
  const logoSrc = resolveLogoSrc(settings.logoUrl);

  const logoImg = logoSrc
    ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(companyName)} Logo" style="max-height: ${logoMaxHeight}px; max-width: 160px; object-fit: contain; display: block; flex-shrink: 0;" />`
    : '';

  return `
    <div style="display: flex; align-items: center; gap: 12px;">
      ${logoImg}
      <div>
        <div style="font-size: ${nameSize}px; font-weight: 800; color: #0f172a; letter-spacing: -0.4px; line-height: 1.2;">${escapeHtml(companyName)}</div>
        ${settings.tagline ? `<div style="font-size: 12px; color: #64748b; margin-top: 3px;">${escapeHtml(settings.tagline)}</div>` : ''}
      </div>
    </div>
  `;
}

async function getCompanySettings(agencyId = null) {
  let settings = null;
  if (agencyId) {
    settings = await Settings.findOne({ agency: agencyId });
    if (!settings) {
      const agency = await Agency.findById(agencyId);
      if (agency) {
        return {
          companyName: agency.name || 'AeroDesk',
          tagline: 'Travel & Aviation Agency ERP',
          address: agency.address || '',
          phone: agency.phone || '',
          email: agency.email || '',
          website: '',
          currency: 'BDT',
          logoUrl: ''
        };
      }
    }
  }
  if (!settings) {
    settings = {
      companyName: 'AeroDesk',
      tagline: 'Travel & Aviation Agency ERP',
      address: 'Dhaka, Bangladesh',
      phone: '+880 1700-000000',
      email: 'admin@aerodesk.com',
      website: '',
      currency: 'BDT',
      logoUrl: ''
    };
  }
  return settings;
}

/**
 * Generate Money Receipt Voucher HTML
 */
export async function renderMoneyReceiptHtml(receipt, client, agencyId = null) {
  const settings = await getCompanySettings(agencyId || receipt.agency);
  const amount = Number(receipt.amount ?? receipt.totalSell ?? 0);
  const words = numberToWords(amount);
  const formattedAmount = formatMoney(amount);
  const currency = settings.currency || 'BDT';
  const brandHeaderHtml = buildBrandHeaderHtml(settings, { logoMaxHeight: 60, nameSize: 22 });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Money Receipt - ${escapeHtml(receipt.ref)}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      margin: 0;
      padding: 20px;
      background: #f8fafc;
      font-size: 14px;
      line-height: 1.5;
    }
    .voucher-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      max-width: 800px;
      margin: 0 auto;
      padding: 32px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
      position: relative;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
    }
    .company-details {
      text-align: right;
      font-size: 12px;
      color: #475569;
    }
    .voucher-title-wrap {
      text-align: center;
      margin: 20px 0;
    }
    .voucher-title {
      display: inline-block;
      background: #0f172a;
      color: #ffffff;
      padding: 6px 20px;
      border-radius: 20px;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .meta-grid {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    .meta-grid td {
      padding: 6px 10px;
    }
    .meta-label {
      font-weight: 600;
      color: #64748b;
      width: 15%;
    }
    .meta-value {
      font-weight: 600;
      color: #0f172a;
      border-bottom: 1px dashed #cbd5e1;
    }
    .amount-box {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 16px 20px;
      margin: 24px 0;
    }
    .amount-in-words {
      font-style: italic;
      color: #334155;
      font-size: 14px;
      margin-top: 6px;
      font-weight: 500;
    }
    .amount-num {
      font-size: 22px;
      font-weight: 800;
      color: #0f172a;
    }
    .signatures {
      width: 100%;
      margin-top: 60px;
      border-collapse: collapse;
    }
    .signatures td {
      width: 50%;
      padding-top: 40px;
      text-align: center;
      vertical-align: bottom;
    }
    .sig-line {
      border-top: 1px solid #475569;
      width: 70%;
      margin: 0 auto 6px auto;
    }
    .sig-text {
      font-size: 12px;
      font-weight: 600;
      color: #475569;
    }
    @media print {
      body { background: transparent; padding: 0; }
      .voucher-card { border: none; box-shadow: none; padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="text-align: center; margin-bottom: 16px;">
    <button onclick="window.print()" style="background: #0ea5e9; color: #fff; border: none; padding: 8px 24px; font-weight: 600; border-radius: 6px; cursor: pointer;">Print Receipt</button>
  </div>

  <div class="voucher-card">
    <table class="header-table">
      <tr>
        <td style="vertical-align: middle;">
          ${brandHeaderHtml}
        </td>
        <td class="company-details" style="vertical-align: middle;">
          <div><strong>${escapeHtml(settings.companyName || 'AeroDesk')}</strong></div>
          ${settings.address ? `<div>${escapeHtml(settings.address)}</div>` : ''}
          ${settings.phone ? `<div>Phone: ${escapeHtml(settings.phone)}</div>` : ''}
          ${settings.email ? `<div>Email: ${escapeHtml(settings.email)}</div>` : ''}
          ${settings.website ? `<div>${escapeHtml(settings.website)}</div>` : ''}
        </td>
      </tr>
    </table>

    <div class="voucher-title-wrap">
      <div class="voucher-title">Money Receipt</div>
    </div>

    <table class="meta-grid">
      <tr>
        <td class="meta-label">Receipt No:</td>
        <td class="meta-value" style="width: 35%;"><strong>${escapeHtml(receipt.ref)}</strong></td>
        <td class="meta-label">Date:</td>
        <td class="meta-value">${new Date(receipt.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
      </tr>
      <tr>
        <td class="meta-label">Received From:</td>
        <td class="meta-value" colspan="3"><strong>${escapeHtml((client?.name || receipt.clientName || 'VALUED CLIENT').toUpperCase())}</strong></td>
      </tr>
      <tr>
        <td class="meta-label">Payment Mode:</td>
        <td class="meta-value">${escapeHtml(receipt.mode || 'CASH')} ${receipt.bankName ? `(${escapeHtml(receipt.bankName)})` : ''}</td>
        <td class="meta-label">Ref / Cheque:</td>
        <td class="meta-value">${escapeHtml(receipt.chequeNo || receipt.transactionId || 'N/A')}</td>
      </tr>
      <tr>
        <td class="meta-label">Particulars:</td>
        <td class="meta-value" colspan="3">${escapeHtml(receipt.remarks || 'Payment on account')}</td>
      </tr>
    </table>

    <div class="amount-box">
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span style="font-size: 13px; font-weight: 700; color: #64748b; text-transform: uppercase;">Amount Received:</span>
        <span class="amount-num">${escapeHtml(currency)} ${formattedAmount}</span>
      </div>
      <div class="amount-in-words">
        <strong>In Words:</strong> ${escapeHtml(words)}
      </div>
    </div>

    <table class="signatures">
      <tr>
        <td>
          <div class="sig-line"></div>
          <div class="sig-text">Customer Signature</div>
        </td>
        <td>
          <div class="sig-line"></div>
          <div class="sig-text">Authorized Signature & Seal</div>
        </td>
      </tr>
    </table>
  </div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() {
        window.print();
      }, 350);
    });
  </script>
</body>
</html>
`;
}

/**
 * Generate Client / Supplier Statement HTML
 */
export async function renderStatementHtml({ title, partyName, partyDetails, period, openingBalance, closingBalance, rows, currency = null, agencyId = null }) {
  const settings = await getCompanySettings(agencyId);
  const effectiveCurrency = currency || settings.currency || 'BDT';
  const brandHeaderHtml = buildBrandHeaderHtml(settings, { logoMaxHeight: 52, nameSize: 20 });
  const contactLine = [
    settings.address,
    settings.phone ? `Phone: ${settings.phone}` : '',
    settings.email ? `Email: ${settings.email}` : ''
  ].filter(Boolean).join(' | ');

  const rowsMarkup = rows.map(r => `
    <tr style="border-bottom: 1px solid #e2e8f0;">
      <td style="padding: 8px 10px; font-size: 12px;">${new Date(r.date).toLocaleDateString('en-GB')}</td>
      <td style="padding: 8px 10px; font-size: 12px; font-weight: 600;">${escapeHtml(r.ref)}</td>
      <td style="padding: 8px 10px; font-size: 12px;">${escapeHtml(r.description || r.type)}</td>
      <td style="padding: 8px 10px; font-size: 12px; text-align: right; color: #0f172a;">${r.debit || r.cost ? formatMoney(r.debit || r.cost) : '-'}</td>
      <td style="padding: 8px 10px; font-size: 12px; text-align: right; color: #16a34a;">${r.credit || r.depositOrPayment ? formatMoney(r.credit || r.depositOrPayment) : '-'}</td>
      <td style="padding: 8px 10px; font-size: 12px; text-align: right; font-weight: 700;">${formatMoney(r.balance ?? r.due ?? 0)}</td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} - ${escapeHtml(partyName)}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      color: #0f172a;
      padding: 20px;
      background: #f8fafc;
    }
    .report-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 30px;
      max-width: 900px;
      margin: 0 auto;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 16px;
    }
    table.data-table th {
      background: #0f172a;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      padding: 8px 10px;
      text-align: left;
    }
    @media print {
      body { background: transparent; padding: 0; }
      .report-card { border: none; box-shadow: none; padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="text-align: center; margin-bottom: 16px;">
    <button onclick="window.print()" style="background: #0ea5e9; color: #fff; border: none; padding: 8px 24px; font-weight: 600; border-radius: 6px; cursor: pointer;">Print Statement</button>
  </div>

  <div class="report-card">
    <table style="width: 100%; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
      <tr>
        <td style="vertical-align: middle;">
          ${brandHeaderHtml}
          ${contactLine ? `<div style="font-size: 12px; color: #64748b; margin-top: 6px;">${escapeHtml(contactLine)}</div>` : ''}
        </td>
        <td style="text-align: right; vertical-align: middle;">
          <h2 style="margin: 0; font-size: 18px; text-transform: uppercase;">${escapeHtml(title)}</h2>
          <div style="font-size: 12px; color: #64748b;">Period: ${escapeHtml(period?.from || 'All time')} to ${escapeHtml(period?.to || 'Present')}</div>
        </td>
      </tr>
    </table>

    <table style="width: 100%; margin-bottom: 16px; font-size: 13px;">
      <tr>
        <td>
          <strong>Statement For:</strong> <span style="font-size: 15px; font-weight: 700;">${escapeHtml(partyName)}</span><br />
          <span style="color: #64748b;">${escapeHtml(partyDetails || '')}</span>
        </td>
        <td style="text-align: right;">
          <div>Opening Balance: <strong>${escapeHtml(effectiveCurrency)} ${formatMoney(openingBalance)}</strong></div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 4px;">
            Closing Balance: ${escapeHtml(effectiveCurrency)} ${formatMoney(closingBalance)}
          </div>
        </td>
      </tr>
    </table>

    <table class="data-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Ref</th>
          <th>Description</th>
          <th style="text-align: right;">Debit (${escapeHtml(effectiveCurrency)})</th>
          <th style="text-align: right;">Credit (${escapeHtml(effectiveCurrency)})</th>
          <th style="text-align: right;">Balance (${escapeHtml(effectiveCurrency)})</th>
        </tr>
      </thead>
      <tbody>
        ${rowsMarkup}
      </tbody>
    </table>
  </div>

  <script>
    window.addEventListener('load', function() {
      setTimeout(function() {
        window.print();
      }, 350);
    });
  </script>
</body>
</html>
  `;
}
