import QRCode from 'qrcode';
import { calculateWcagContrast } from './color';

export type QrMode = 'url' | 'text' | 'wifi' | 'vcard';

export interface QrPayloadFields {
  mode: QrMode;
  url: string;
  text: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  vcardName: string;
  vcardOrg: string;
  vcardPhone: string;
  vcardEmail: string;
  vcardUrl: string;
}

function escapeWifi(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

function escapeVCard(val: string): string {
  return val.replace(/\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

export function buildQrPayload(fields: QrPayloadFields): {
  payload: string;
  error: string | null;
} {
  switch (fields.mode) {
    case 'url': {
      const trimmed = fields.url.trim();
      if (!trimmed) return { payload: '', error: 'Enter a URL to encode.' };
      try {
        const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        const parsed = new URL(candidate);
        if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
          return { payload: '', error: 'Enter a valid web address (e.g., https://thedocsy.app).' };
        }
        return { payload: candidate, error: null };
      } catch {
        return { payload: '', error: 'Enter a valid URL (e.g., https://example.com).' };
      }
    }

    case 'text': {
      const trimmed = fields.text.trim();
      if (!trimmed) return { payload: '', error: 'Enter text to encode.' };
      if (trimmed.length > 900) {
        return { payload: '', error: 'Keep text under 900 characters for reliable scanning.' };
      }
      return { payload: trimmed, error: null };
    }

    case 'wifi': {
      const ssid = fields.wifiSsid.trim();
      if (!ssid) return { payload: '', error: 'Enter a Wi-Fi network name (SSID).' };
      if (fields.wifiEncryption !== 'nopass' && !fields.wifiPassword) {
        return {
          payload: '',
          error: 'Enter the Wi-Fi password or switch security to None (Open).',
        };
      }
      const enc = fields.wifiEncryption;
      const passPart = enc === 'nopass' ? '' : `P:${escapeWifi(fields.wifiPassword)};`;
      const hiddenPart = fields.wifiHidden ? 'H:true;' : '';
      return {
        payload: `WIFI:T:${enc};S:${escapeWifi(ssid)};${passPart}${hiddenPart};`,
        error: null,
      };
    }

    case 'vcard': {
      const name = fields.vcardName.trim();
      if (!name) return { payload: '', error: 'Enter a contact full name.' };
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${escapeVCard(name)}`,
      ];
      if (fields.vcardOrg.trim()) lines.push(`ORG:${escapeVCard(fields.vcardOrg.trim())}`);
      if (fields.vcardPhone.trim()) lines.push(`TEL:${fields.vcardPhone.trim()}`);
      if (fields.vcardEmail.trim()) lines.push(`EMAIL:${fields.vcardEmail.trim()}`);
      if (fields.vcardUrl.trim()) lines.push(`URL:${fields.vcardUrl.trim()}`);
      lines.push('END:VCARD');
      return { payload: lines.join('\n'), error: null };
    }
  }
}

export interface QrRenderResult {
  svgString: string;
  pngDataUrl: string;
  contrastWarning: string | null;
}

export async function generateQrOutputs(
  payload: string,
  options: {
    size: number;
    fgColor: string;
    bgColor: string;
    margin?: number;
  }
): Promise<QrRenderResult> {
  const { ratio } = calculateWcagContrast(options.fgColor, options.bgColor);
  const contrastWarning =
    ratio < 3.0
      ? `Low contrast (${ratio.toFixed(1)}:1). Dark foreground on light background scans most reliably.`
      : null;

  const qrOpts = {
    width: options.size,
    margin: options.margin ?? 2,
    errorCorrectionLevel: 'M' as const,
    color: {
      dark: options.fgColor,
      light: options.bgColor,
    },
  };

  const [svgString, pngDataUrl] = await Promise.all([
    QRCode.toString(payload, { ...qrOpts, type: 'svg' }),
    QRCode.toDataURL(payload, qrOpts),
  ]);

  return { svgString, pngDataUrl, contrastWarning };
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadSvgString(svg: string, filename: string): void {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
