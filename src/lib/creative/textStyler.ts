export interface TextStyleVariant {
  id: string;
  name: string;
  note?: string;
  transform: (input: string) => string;
}

function mapRange(
  input: string,
  upperStart: number,
  lowerStart: number,
  digitStart?: number
): string {
  return Array.from(input)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(upperStart + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(lowerStart + (code - 97));
      if (digitStart !== undefined && code >= 48 && code <= 57) {
        return String.fromCodePoint(digitStart + (code - 48));
      }
      return ch;
    })
    .join('');
}

const SCRIPT_EXCEPTIONS: Record<string, string> = {
  B: 'ℬ',
  E: 'ℰ',
  F: 'ℱ',
  H: 'ℋ',
  I: 'ℐ',
  L: 'ℒ',
  M: 'ℳ',
  R: 'ℛ',
  e: 'ℯ',
  g: 'ℊ',
  o: 'ℴ',
};

function toScript(input: string): string {
  return Array.from(input)
    .map((ch) => {
      if (SCRIPT_EXCEPTIONS[ch]) return SCRIPT_EXCEPTIONS[ch];
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d4d0 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4ea + (code - 97));
      return ch;
    })
    .join('');
}

function toCircled(input: string): string {
  return Array.from(input)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + (code - 97));
      if (code >= 49 && code <= 57) return String.fromCodePoint(0x2460 + (code - 49));
      if (code === 48) return '⓪';
      return ch;
    })
    .join('');
}

function toFullwidth(input: string): string {
  return Array.from(input)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code === 32) return '\u3000';
      if (code >= 33 && code <= 126) return String.fromCodePoint(code + 0xfee0);
      return ch;
    })
    .join('');
}

function toSmallCaps(input: string): string {
  const map: Record<string, string> = {
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
    j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
    s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
  };
  return Array.from(input)
    .map((ch) => map[ch] ?? ch)
    .join('');
}

export const TEXT_STYLE_VARIANTS: TextStyleVariant[] = [
  {
    id: 'bold-sans',
    name: 'Bold Sans',
    transform: (s) => mapRange(s, 0x1d5d4, 0x1d5ee, 0x1d7ec),
  },
  {
    id: 'italic-sans',
    name: 'Italic Sans',
    transform: (s) => mapRange(s, 0x1d608, 0x1d622),
  },
  {
    id: 'bold-italic-sans',
    name: 'Bold Italic Sans',
    transform: (s) => mapRange(s, 0x1d63c, 0x1d656),
  },
  {
    id: 'bold-serif',
    name: 'Bold Serif',
    transform: (s) => mapRange(s, 0x1d400, 0x1d41a, 0x1d7ce),
  },
  {
    id: 'monospace',
    name: 'Monospace',
    transform: (s) => mapRange(s, 0x1d670, 0x1d68a, 0x1d7f6),
  },
  {
    id: 'script',
    name: 'Script',
    transform: toScript,
  },
  {
    id: 'circled',
    name: 'Circled',
    transform: toCircled,
  },
  {
    id: 'fullwidth',
    name: 'Fullwidth',
    transform: toFullwidth,
  },
  {
    id: 'small-caps',
    name: 'Small Caps',
    transform: toSmallCaps,
  },
  {
    id: 'spaced',
    name: 'Wide Spaced',
    transform: (s) => Array.from(s).join(' '),
  },
];

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
