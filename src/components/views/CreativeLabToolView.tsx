import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronRight,
  Copy,
  Download,
  ImagePlus,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import type { ToolDefinition } from '../../data/tools';
import {
  MEME_TEMPLATES,
  exportCanvasAsPng,
  redrawSignatureCanvas,
  renderMemeCanvas,
  type MemeTextAlign,
  type SignatureStroke,
  type StrokePoint,
} from '../../lib/creative/canvas';
import {
  calculateWcagContrast,
  formatRgbString,
  generatePalette,
  hexToRgb,
  normalizeHex,
  rgbToHex,
  type PaletteHarmony,
} from '../../lib/creative/color';
import { getDailyPrompt } from '../../lib/creative/dailyChallenge';
import {
  buildQrPayload,
  downloadDataUrl,
  downloadSvgString,
  generateQrOutputs,
  type QrMode,
  type QrRenderResult,
} from '../../lib/creative/qr';
import { TEXT_STYLE_VARIANTS, copyToClipboard } from '../../lib/creative/textStyler';
import { PrivacyBadge } from '../tools/PrivacyBadge';

interface CreativeLabToolViewProps {
  tool: ToolDefinition;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}

const FONT_OPTIONS = [
  { label: 'Plus Jakarta Sans', stack: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" },
  { label: 'DM Sans', stack: "'DM Sans', ui-sans-serif, system-ui, sans-serif" },
  { label: 'JetBrains Mono', stack: "'JetBrains Mono', ui-monospace, monospace" },
  { label: 'System UI Sans', stack: "ui-sans-serif, system-ui, -apple-system, sans-serif" },
  { label: 'Georgia (Serif)', stack: "Georgia, Cambria, 'Times New Roman', serif" },
  { label: 'Courier New (Mono)', stack: "'Courier New', Courier, monospace" },
];

export function CreativeLabToolView({
  tool,
  onNavigate,
  onNotify,
}: CreativeLabToolViewProps) {
  // === Meme Generator state ===
  const memeCanvasRef = useRef<HTMLCanvasElement>(null);
  const memeFileRef = useRef<HTMLInputElement>(null);
  const [memeImage, setMemeImage] = useState<HTMLImageElement | null>(null);
  const [memeImageName, setMemeImageName] = useState<string | null>(null);
  const [memeTemplateId, setMemeTemplateId] = useState(MEME_TEMPLATES[0].id);
  const [memeTop, setMemeTop] = useState('WHEN THE PDF MERGES');
  const [memeBottom, setMemeBottom] = useState('WITHOUT UPLOADING A SINGLE BYTE');
  const [memeFontSize, setMemeFontSize] = useState(44);
  const [memeColor, setMemeColor] = useState('#ECE5F2');
  const [memeOutlineColor, setMemeOutlineColor] = useState('#0B0A0F');
  const [memeOutlineWidth, setMemeOutlineWidth] = useState(4);
  const [memeAlign, setMemeAlign] = useState<MemeTextAlign>('center');
  const [memeTopOffset, setMemeTopOffset] = useState(6);
  const [memeBottomOffset, setMemeBottomOffset] = useState(6);
  const [memeUppercase, setMemeUppercase] = useState(true);
  const [memeError, setMemeError] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () => MEME_TEMPLATES.find((t) => t.id === memeTemplateId) ?? MEME_TEMPLATES[0],
    [memeTemplateId]
  );

  useEffect(() => {
    if (tool.id !== 'meme-generator' || !memeCanvasRef.current) return;
    renderMemeCanvas(memeCanvasRef.current, {
      image: memeImage,
      template: selectedTemplate,
      topText: memeTop,
      bottomText: memeBottom,
      fontSize: memeFontSize,
      textColor: memeColor,
      outlineColor: memeOutlineColor,
      outlineWidth: memeOutlineWidth,
      align: memeAlign,
      topOffsetPct: memeTopOffset,
      bottomOffsetPct: memeBottomOffset,
      uppercase: memeUppercase,
    });
  }, [
    tool.id,
    memeImage,
    selectedTemplate,
    memeTop,
    memeBottom,
    memeFontSize,
    memeColor,
    memeOutlineColor,
    memeOutlineWidth,
    memeAlign,
    memeTopOffset,
    memeBottomOffset,
    memeUppercase,
  ]);

  const handleMemeUpload = (file: File | undefined) => {
    if (!file) return;
    setMemeError(null);
    if (!file.type.startsWith('image/')) {
      setMemeError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setMemeImage(img);
      setMemeImageName(file.name);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setMemeError('Could not load that image. Try another PNG, JPG, or WebP file.');
    };
    img.src = url;
  };

  // === Font Playground state ===
  const [fontText, setFontText] = useState('Clarity makes every document faster to read.');
  const [fontLabel, setFontLabel] = useState(FONT_OPTIONS[0].label);
  const [fontSize, setFontSize] = useState(32);
  const [fontWeight, setFontWeight] = useState(600);
  const [letterSpacing, setLetterSpacing] = useState(-0.02);
  const [lineHeight, setLineHeight] = useState(1.25);
  const [textAlign, setTextAlign] = useState<MemeTextAlign>('left');

  // === Color Playground state ===
  const [fgColor, setFgColor] = useState('#ECE5F2');
  const [fgInput, setFgInput] = useState('#ECE5F2');
  const [bgColor, setBgColor] = useState('#16121B');
  const [bgInput, setBgInput] = useState('#16121B');
  const [paletteBase, setPaletteBase] = useState('#D4A5FF');
  const [harmony, setHarmony] = useState<PaletteHarmony>('complementary');

  // === Signature Creator state ===
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<SignatureStroke | null>(null);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [inkColor, setInkColor] = useState('#D4A5FF');
  const [strokeWidth, setStrokeWidth] = useState(3);

  useEffect(() => {
    if (tool.id !== 'signature-creator' || !sigCanvasRef.current) return;
    redrawSignatureCanvas(sigCanvasRef.current, strokes);
  }, [tool.id, strokes]);

  const getSigPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const point = getSigPoint(e);
    const stroke: SignatureStroke = {
      points: [point],
      color: inkColor,
      width: strokeWidth,
    };
    activeStrokeRef.current = stroke;
    redrawSignatureCanvas(canvas, [...strokes, stroke]);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    const canvas = sigCanvasRef.current;
    if (!active || !canvas) return;
    active.points.push(getSigPoint(e));
    redrawSignatureCanvas(canvas, [...strokes, active]);
  };

  const handleSigPointerUp = () => {
    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, active]);
  };

  // === QR Generator state ===
  const [qrMode, setQrMode] = useState<QrMode>('url');
  const [qrUrl, setQrUrl] = useState('https://thedocsy.app');
  const [qrText, setQrText] = useState('TheDocsy by EarthInfo System');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);
  const [vcardName, setVcardName] = useState('');
  const [vcardOrg, setVcardOrg] = useState('');
  const [vcardPhone, setVcardPhone] = useState('');
  const [vcardEmail, setVcardEmail] = useState('');
  const [vcardUrl, setVcardUrl] = useState('');
  const [qrFg, setQrFg] = useState('#0B0A0F');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrSize, setQrSize] = useState(320);
  const [qrOutput, setQrOutput] = useState<QrRenderResult | null>(null);
  const [qrGenError, setQrGenError] = useState<string | null>(null);

  const qrPayloadState = useMemo(
    () =>
      buildQrPayload({
        mode: qrMode,
        url: qrUrl,
        text: qrText,
        wifiSsid,
        wifiPassword,
        wifiEncryption,
        wifiHidden,
        vcardName,
        vcardOrg,
        vcardPhone,
        vcardEmail,
        vcardUrl,
      }),
    [
      qrMode,
      qrUrl,
      qrText,
      wifiSsid,
      wifiPassword,
      wifiEncryption,
      wifiHidden,
      vcardName,
      vcardOrg,
      vcardPhone,
      vcardEmail,
      vcardUrl,
    ]
  );

  useEffect(() => {
    if (tool.id !== 'qr-generator') return;
    if (qrPayloadState.error || !qrPayloadState.payload) {
      setQrOutput(null);
      setQrGenError(null);
      return;
    }

    let cancelled = false;
    generateQrOutputs(qrPayloadState.payload, {
      size: qrSize,
      fgColor: qrFg,
      bgColor: qrBg,
      margin: 2,
    })
      .then((res) => {
        if (!cancelled) {
          setQrOutput(res);
          setQrGenError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrOutput(null);
          setQrGenError('Could not encode this payload as a QR code. Try shortening it.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tool.id, qrPayloadState, qrSize, qrFg, qrBg]);

  // === Text Styler state ===
  const [styledInput, setStyledInput] = useState('TheDocsy Workspace');

  // === Daily Creative Challenge state (deterministic by day-of-year, no streaks) ===
  const daily = useMemo(() => getDailyPrompt(), []);
  const noteKey = `foliogrid:daily-note:${daily.dateKey}`;
  const doneKey = `foliogrid:daily-done:${daily.dateKey}`;
  const [challengeNote, setChallengeNote] = useState('');
  const [challengeDone, setChallengeDone] = useState(false);

  useEffect(() => {
    if (tool.id !== 'daily-challenge') return;
    try {
      setChallengeNote(localStorage.getItem(noteKey) ?? '');
      setChallengeDone(localStorage.getItem(doneKey) === 'true');
    } catch {
      // ignore storage errors
    }
  }, [tool.id, noteKey, doneKey]);

  const handleCopy = async (value: string, label: string) => {
    const ok = await copyToClipboard(value);
    onNotify(ok ? `${label} copied.` : `Select and copy ${label.toLowerCase()} manually.`);
  };

  const renderContent = () => {
    switch (tool.id) {
      case 'meme-generator':
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-7 min-w-0">
              <div className="overflow-hidden rounded-lg border border-[#261F2E] bg-[#0B0A0F]">
                <canvas
                  ref={memeCanvasRef}
                  className="block h-auto w-full"
                  aria-label="Live meme canvas preview"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={memeFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handleMemeUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => memeFileRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4A5FF]/40 bg-[#D4A5FF]/10 px-3 font-medium text-[#D4A5FF] hover:bg-[#D4A5FF]/20"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload Image
                  </button>
                  {memeImageName && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemeImage(null);
                        setMemeImageName(null);
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-2.5 text-[#9C92A6] hover:text-[#ECE5F2]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear ({memeImageName})
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-[#9C92A6]">Exports full-res PNG</span>
              </div>
              {memeError && (
                <p role="alert" className="text-xs text-rose-400">
                  {memeError}
                </p>
              )}
            </div>

            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-5 text-xs min-w-0">
              <div>
                <label htmlFor="meme-top" className="block font-medium text-[#ECE5F2]">
                  Top Caption
                </label>
                <input
                  id="meme-top"
                  type="text"
                  value={memeTop}
                  onChange={(e) => setMemeTop(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="meme-bottom" className="block font-medium text-[#ECE5F2]">
                  Bottom Caption
                </label>
                <input
                  id="meme-bottom"
                  type="text"
                  value={memeBottom}
                  onChange={(e) => setMemeBottom(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                />
              </div>

              {!memeImage && (
                <div>
                  <p className="mb-1.5 font-medium text-[#ECE5F2]">Canvas Preset</p>
                  <div className="grid grid-cols-2 gap-2">
                    {MEME_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setMemeTemplateId(tpl.id)}
                        className={`flex h-9 items-center gap-2 rounded-lg border px-2.5 text-left ${
                          memeTemplateId === tpl.id
                            ? 'border-[#D4A5FF] bg-[#D4A5FF]/10 text-[#ECE5F2]'
                            : 'border-[#261F2E] bg-[#0B0A0F] text-[#9C92A6]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                          style={{ backgroundColor: tpl.bgColor }}
                        />
                        <span className="truncate">{tpl.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="meme-text-color" className="block font-medium text-[#ECE5F2]">
                    Text Color
                  </label>
                  <input
                    id="meme-text-color"
                    type="color"
                    value={memeColor}
                    onChange={(e) => setMemeColor(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                </div>
                <div>
                  <label htmlFor="meme-outline-color" className="block font-medium text-[#ECE5F2]">
                    Outline Color
                  </label>
                  <input
                    id="meme-outline-color"
                    type="color"
                    value={memeOutlineColor}
                    onChange={(e) => setMemeOutlineColor(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="meme-font-size">Font Size</label>
                    <span className="font-mono text-[#D4A5FF] tabular-nums">{memeFontSize}px</span>
                  </div>
                  <input
                    id="meme-font-size"
                    type="range"
                    min={20}
                    max={80}
                    value={memeFontSize}
                    onChange={(e) => setMemeFontSize(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E288B8]"
                  />
                </div>
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="meme-outline-w">Outline</label>
                    <span className="font-mono text-[#D4A5FF] tabular-nums">{memeOutlineWidth}px</span>
                  </div>
                  <input
                    id="meme-outline-w"
                    type="range"
                    min={0}
                    max={10}
                    value={memeOutlineWidth}
                    onChange={(e) => setMemeOutlineWidth(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E288B8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="meme-top-pos">Top Offset</label>
                    <span className="font-mono text-[#D4A5FF] tabular-nums">{memeTopOffset}%</span>
                  </div>
                  <input
                    id="meme-top-pos"
                    type="range"
                    min={2}
                    max={35}
                    value={memeTopOffset}
                    onChange={(e) => setMemeTopOffset(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E288B8]"
                  />
                </div>
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="meme-bot-pos">Bottom Offset</label>
                    <span className="font-mono text-[#D4A5FF] tabular-nums">{memeBottomOffset}%</span>
                  </div>
                  <input
                    id="meme-bot-pos"
                    type="range"
                    min={2}
                    max={35}
                    value={memeBottomOffset}
                    onChange={(e) => setMemeBottomOffset(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E288B8]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1">
                  {(
                    [
                      { id: 'left', icon: AlignLeft, label: 'Align left' },
                      { id: 'center', icon: AlignCenter, label: 'Align center' },
                      { id: 'right', icon: AlignRight, label: 'Align right' },
                    ] as const
                  ).map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMemeAlign(id)}
                      aria-label={label}
                      className={`flex h-8 w-9 items-center justify-center rounded ${
                        memeAlign === id ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-[#ECE5F2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={memeUppercase}
                    onChange={(e) => setMemeUppercase(e.target.checked)}
                    className="h-4 w-4 accent-[#D4A5FF]"
                  />
                  All Caps
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!memeCanvasRef.current) return;
                  exportCanvasAsPng(memeCanvasRef.current, 'thedocsy-meme.png');
                  onNotify('Meme PNG exported locally.');
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg btn-mauve-primary px-4 font-semibold hover:bg-[#D171A6] transition-colors"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PNG
              </button>
            </div>
          </div>
        );

      case 'font-playground': {
        const selectedFont = FONT_OPTIONS.find((f) => f.label === fontLabel) ?? FONT_OPTIONS[0];
        const cssSnippet = [
          `font-family: ${selectedFont.stack};`,
          `font-size: ${fontSize}px;`,
          `font-weight: ${fontWeight};`,
          `letter-spacing: ${letterSpacing}em;`,
          `line-height: ${lineHeight};`,
          `text-align: ${textAlign};`,
        ].join('\n');

        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-8 min-w-0">
              <label htmlFor="font-preview-input" className="sr-only">
                Editable typography preview text
              </label>
              <textarea
                id="font-preview-input"
                rows={4}
                value={fontText}
                onChange={(e) => setFontText(e.target.value)}
                className="w-full resize-y rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-4 sm:p-5 text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
                style={{
                  fontFamily: selectedFont.stack,
                  fontSize: `${fontSize}px`,
                  fontWeight,
                  letterSpacing: `${letterSpacing}em`,
                  lineHeight,
                  textAlign,
                }}
              />
              <div className="rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#9C92A6]">Generated CSS</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(cssSnippet, 'CSS snippet')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#261F2E] bg-[#16121B] px-2.5 text-xs text-[#D4A5FF] hover:border-[#D4A5FF]/60"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy CSS
                  </button>
                </div>
                <pre className="mt-2.5 overflow-x-auto font-mono text-xs text-[#ECE5F2]">
                  {cssSnippet}
                </pre>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-4 text-xs min-w-0">
              <div>
                <label htmlFor="font-family-select" className="block font-medium text-[#ECE5F2]">
                  Typeface
                </label>
                <select
                  id="font-family-select"
                  value={fontLabel}
                  onChange={(e) => setFontLabel(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                >
                  {FONT_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex justify-between">
                  <label htmlFor="font-size-range">Font Size</label>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">{fontSize}px</span>
                </div>
                <input
                  id="font-size-range"
                  type="range"
                  min={14}
                  max={64}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#E288B8]"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <label htmlFor="font-weight-range">Weight</label>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">{fontWeight}</span>
                </div>
                <input
                  id="font-weight-range"
                  type="range"
                  min={400}
                  max={800}
                  step={100}
                  value={fontWeight}
                  onChange={(e) => setFontWeight(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#E288B8]"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <label htmlFor="font-track-range">Letter Spacing</label>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">{letterSpacing}em</span>
                </div>
                <input
                  id="font-track-range"
                  type="range"
                  min={-0.05}
                  max={0.2}
                  step={0.01}
                  value={letterSpacing}
                  onChange={(e) => setLetterSpacing(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#E288B8]"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <label htmlFor="font-lh-range">Line Height</label>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">{lineHeight}</span>
                </div>
                <input
                  id="font-lh-range"
                  type="range"
                  min={1}
                  max={2.2}
                  step={0.05}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#E288B8]"
                />
              </div>
              <div>
                <p className="mb-1.5 font-medium text-[#ECE5F2]">Alignment</p>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1">
                  {(
                    [
                      { id: 'left', icon: AlignLeft, label: 'Left' },
                      { id: 'center', icon: AlignCenter, label: 'Center' },
                      { id: 'right', icon: AlignRight, label: 'Right' },
                    ] as const
                  ).map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTextAlign(id)}
                      className={`flex h-9 items-center justify-center gap-1 rounded text-[11px] font-medium ${
                        textAlign === id ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'color-playground': {
        const contrast = calculateWcagContrast(fgColor, bgColor);
        const fgRgb = hexToRgb(fgColor);
        const bgRgb = hexToRgb(bgColor);
        const palette = generatePalette(paletteBase, harmony);

        const applyHexInput = (
          raw: string,
          setInput: (v: string) => void,
          setColor: (v: string) => void
        ) => {
          setInput(raw);
          const valid = normalizeHex(raw);
          if (valid) setColor(valid);
        };

        const updateRgbChannel = (
          channel: 'r' | 'g' | 'b',
          value: number,
          current: { r: number; g: number; b: number },
          setColor: (hex: string) => void,
          setInput: (hex: string) => void
        ) => {
          const clamped = Math.max(0, Math.min(255, Number.isFinite(value) ? value : 0));
          const nextHex = rgbToHex({ ...current, [channel]: clamped });
          setColor(nextHex);
          setInput(nextHex);
        };

        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-7 min-w-0">
              <div
                className="rounded-xl border border-[#261F2E] p-6 sm:p-8 transition-colors"
                style={{ backgroundColor: bgColor, color: fgColor }}
              >
                <p className="font-display text-xl sm:text-2xl font-bold">
                  Readable contrast makes tools effortless.
                </p>
                <p className="mt-2 max-w-xl text-sm opacity-90">
                  Evaluated live against WCAG 2.1 normal-text and large-text thresholds inside your browser.
                </p>
              </div>

              <div className="space-y-3 border-t border-[#261F2E] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor="palette-base-color" className="text-xs font-medium text-[#ECE5F2]">
                      Palette Builder
                    </label>
                    <input
                      id="palette-base-color"
                      type="color"
                      value={paletteBase}
                      onChange={(e) => setPaletteBase(e.target.value.toUpperCase())}
                      className="h-7 w-9 cursor-pointer rounded border border-[#261F2E] bg-transparent"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1 text-[11px]">
                    {(['complementary', 'analogous', 'monochromatic'] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setHarmony(h)}
                        className={`h-7 rounded px-2.5 capitalize font-medium ${
                          harmony === h ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {palette.map((hex, i) => {
                    const rgbStr = formatRgbString(hexToRgb(hex));
                    return (
                      <div
                        key={`${hex}-${i}`}
                        className="overflow-hidden rounded-lg border border-[#261F2E] bg-[#0B0A0F]"
                      >
                        <div className="h-14 w-full" style={{ backgroundColor: hex }} />
                        <div className="space-y-1 p-2">
                          <button
                            type="button"
                            onClick={() => void handleCopy(hex, `HEX ${hex}`)}
                            className="flex w-full items-center justify-between font-mono text-[10px] text-[#ECE5F2] hover:text-[#D4A5FF]"
                          >
                            <span>{hex}</span>
                            <Copy className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(rgbStr, rgbStr)}
                            className="block w-full truncate text-left font-mono text-[9px] text-[#9C92A6] hover:text-[#D4A5FF]"
                          >
                            {rgbStr}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-5 text-xs min-w-0">
              {/* Foreground */}
              <div className="space-y-2">
                <label htmlFor="fg-hex-input" className="block font-medium text-[#ECE5F2]">
                  Foreground (Text)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Foreground color picker"
                    value={fgColor}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setFgColor(val);
                      setFgInput(val);
                    }}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                  <input
                    id="fg-hex-input"
                    type="text"
                    value={fgInput}
                    onChange={(e) => applyHexInput(e.target.value, setFgInput, setFgColor)}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(fgColor, `HEX ${fgColor}`)}
                    aria-label="Copy foreground HEX"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] text-[#D4A5FF]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['r', 'g', 'b'] as const).map((ch) => (
                    <label key={ch} className="block text-[10px] uppercase text-[#9C92A6]">
                      {ch}
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={fgRgb[ch]}
                        onChange={(e) =>
                          updateRgbChannel(ch, Number(e.target.value), fgRgb, setFgColor, setFgInput)
                        }
                        className="mt-1 h-8 w-full rounded border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-xs text-[#ECE5F2] tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Background */}
              <div className="space-y-2 border-t border-[#261F2E] pt-4">
                <label htmlFor="bg-hex-input" className="block font-medium text-[#ECE5F2]">
                  Background Surface
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Background color picker"
                    value={bgColor}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setBgColor(val);
                      setBgInput(val);
                    }}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                  <input
                    id="bg-hex-input"
                    type="text"
                    value={bgInput}
                    onChange={(e) => applyHexInput(e.target.value, setBgInput, setBgColor)}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(bgColor, `HEX ${bgColor}`)}
                    aria-label="Copy background HEX"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] text-[#D4A5FF]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['r', 'g', 'b'] as const).map((ch) => (
                    <label key={ch} className="block text-[10px] uppercase text-[#9C92A6]">
                      {ch}
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={bgRgb[ch]}
                        onChange={(e) =>
                          updateRgbChannel(ch, Number(e.target.value), bgRgb, setBgColor, setBgInput)
                        }
                        className="mt-1 h-8 w-full rounded border border-[#261F2E] bg-[#0B0A0F] px-2 font-mono text-xs text-[#ECE5F2] tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* WCAG 2.1 Contrast Readout */}
              <div className="space-y-2 border-t border-[#261F2E] pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[#9C92A6]">WCAG 2.1 Ratio</span>
                  <span className="font-mono text-xl font-bold text-[#D4A5FF] tabular-nums">
                    {contrast.ratio.toFixed(2)}:1
                  </span>
                </div>
                {[
                  { label: 'AA Normal Text (≥ 4.5:1)', pass: contrast.aaNormal },
                  { label: 'AA Large Text (≥ 3.0:1)', pass: contrast.aaLarge },
                  { label: 'AAA Normal Text (≥ 7.0:1)', pass: contrast.aaaNormal },
                  { label: 'AAA Large Text (≥ 4.5:1)', pass: contrast.aaaLarge },
                ].map((check) => (
                  <div key={check.label} className="flex items-center justify-between">
                    <span className="text-[#9C92A6]">{check.label}</span>
                    <span
                      className={`font-semibold ${
                        check.pass ? 'text-[#D4A5FF]' : 'text-rose-400'
                      }`}
                    >
                      {check.pass ? 'Pass' : 'Fail'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      }

      case 'signature-creator':
        return (
          <div className="space-y-4">
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <p className="leading-relaxed">
                A drawn signature is not automatically a legally verified e-signature.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-8 min-w-0">
                <div className="overflow-hidden rounded-lg border border-dashed border-[#261F2E] bg-[#0B0A0F]">
                  <canvas
                    ref={sigCanvasRef}
                    width={900}
                    height={320}
                    onPointerDown={handleSigPointerDown}
                    onPointerMove={handleSigPointerMove}
                    onPointerUp={handleSigPointerUp}
                    onPointerCancel={handleSigPointerUp}
                    aria-label="Signature drawing canvas"
                    className="block h-[220px] w-full touch-none cursor-crosshair sm:h-[280px]"
                  />
                </div>
                <p className="text-xs text-[#9C92A6]">
                  Draw smoothly with mouse, trackpad, stylus, or touch. Exports on a transparent background.
                </p>
              </div>

              <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-4 text-xs min-w-0">
                <div>
                  <p className="mb-2 font-medium text-[#ECE5F2]">Ink Color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {['#D4A5FF', '#ECE5F2', '#E288B8', '#0B0A0F'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setInkColor(c)}
                        className={`h-9 w-9 rounded-lg border-2 ${
                          inkColor === c ? 'border-[#D4A5FF]' : 'border-[#261F2E]'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Select ink color ${c}`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom ink color"
                      value={inkColor}
                      onChange={(e) => setInkColor(e.target.value)}
                      className="h-9 w-9 cursor-pointer rounded border border-[#261F2E] bg-transparent"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="sig-stroke-w">Stroke Width</label>
                    <span className="font-mono text-[#D4A5FF] tabular-nums">{strokeWidth}px</span>
                  </div>
                  <input
                    id="sig-stroke-w"
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="mt-1.5 w-full accent-[#E288B8]"
                  />
                </div>
                <div className="flex flex-col gap-2 border-t border-[#261F2E] pt-3">
                  <button
                    type="button"
                    disabled={strokes.length === 0}
                    onClick={() => {
                      if (!sigCanvasRef.current || strokes.length === 0) return;
                      exportCanvasAsPng(sigCanvasRef.current, 'thedocsy-signature.png');
                      onNotify('Transparent signature PNG downloaded.');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg btn-mauve-primary px-4 font-semibold disabled:opacity-40"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download Transparent PNG
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-medium text-[#ECE5F2] disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes([])}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-medium text-[#ECE5F2] disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'qr-generator':
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#261F2E] bg-[#16121B] p-6 sm:p-8 lg:col-span-6 min-w-0">
              {qrOutput ? (
                <div className="rounded-xl border border-[#261F2E] bg-white p-3">
                  <img
                    src={qrOutput.pngDataUrl}
                    alt="Scannable QR code preview"
                    className="block h-56 w-56 max-w-full object-contain sm:h-64 sm:w-64"
                  />
                </div>
              ) : (
                <div className="flex h-56 w-56 max-w-full items-center justify-center rounded-xl border border-dashed border-[#261F2E] bg-[#0B0A0F] p-4 text-center text-xs text-[#9C92A6]">
                  {qrPayloadState.error || qrGenError || 'Enter valid data to generate a QR code.'}
                </div>
              )}

              {qrOutput?.contrastWarning && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100 max-w-sm"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{qrOutput.contrastWarning}</span>
                </div>
              )}

              {qrOutput && (
                <div className="mt-5 flex w-full max-w-xs flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadDataUrl(qrOutput.pngDataUrl, `thedocsy-qr-${qrMode}.png`);
                      onNotify('QR code PNG downloaded.');
                    }}
                    className="btn-mauve-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadSvgString(qrOutput.svgString, `thedocsy-qr-${qrMode}.svg`);
                      onNotify('QR code SVG downloaded.');
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D4A5FF]/45 bg-[#D4A5FF]/10 px-3.5 text-xs font-semibold text-[#D4A5FF]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    SVG
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5 lg:col-span-6 text-xs min-w-0">
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-1">
                {(['url', 'text', 'wifi', 'vcard'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQrMode(m)}
                    className={`h-8 rounded-md font-medium uppercase ${
                      qrMode === m ? 'bg-[#1B1622] text-[#D4A5FF]' : 'text-[#9C92A6]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {qrMode === 'url' && (
                <div>
                  <label htmlFor="qr-url-input" className="block font-medium text-[#ECE5F2]">
                    Website URL
                  </label>
                  <input
                    id="qr-url-input"
                    type="url"
                    value={qrUrl}
                    onChange={(e) => setQrUrl(e.target.value)}
                    placeholder="https://thedocsy.app"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 font-mono text-xs text-[#ECE5F2]"
                  />
                </div>
              )}

              {qrMode === 'text' && (
                <div>
                  <label htmlFor="qr-text-input" className="block font-medium text-[#ECE5F2]">
                    Plain Text
                  </label>
                  <textarea
                    id="qr-text-input"
                    rows={3}
                    value={qrText}
                    onChange={(e) => setQrText(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2]"
                  />
                </div>
              )}

              {qrMode === 'wifi' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="qr-wifi-ssid" className="block font-medium text-[#ECE5F2]">
                      Network Name (SSID)
                    </label>
                    <input
                      id="qr-wifi-ssid"
                      type="text"
                      value={wifiSsid}
                      onChange={(e) => setWifiSsid(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="qr-wifi-enc" className="block font-medium text-[#ECE5F2]">
                        Security
                      </label>
                      <select
                        id="qr-wifi-enc"
                        value={wifiEncryption}
                        onChange={(e) =>
                          setWifiEncryption(e.target.value as 'WPA' | 'WEP' | 'nopass')
                        }
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                      >
                        <option value="WPA">WPA / WPA2 / WPA3</option>
                        <option value="WEP">WEP</option>
                        <option value="nopass">None (Open)</option>
                      </select>
                    </div>
                    {wifiEncryption !== 'nopass' && (
                      <div>
                        <label htmlFor="qr-wifi-pass" className="block font-medium text-[#ECE5F2]">
                          Password
                        </label>
                        <input
                          id="qr-wifi-pass"
                          type="password"
                          value={wifiPassword}
                          onChange={(e) => setWifiPassword(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                        />
                      </div>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-[#ECE5F2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wifiHidden}
                      onChange={(e) => setWifiHidden(e.target.checked)}
                      className="h-4 w-4 accent-[#D4A5FF]"
                    />
                    Hidden network
                  </label>
                </div>
              )}

              {qrMode === 'vcard' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="qr-vc-name" className="block font-medium text-[#ECE5F2]">
                      Full Name
                    </label>
                    <input
                      id="qr-vc-name"
                      type="text"
                      value={vcardName}
                      onChange={(e) => setVcardName(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                  <div>
                    <label htmlFor="qr-vc-org" className="block font-medium text-[#ECE5F2]">
                      Organization
                    </label>
                    <input
                      id="qr-vc-org"
                      type="text"
                      value={vcardOrg}
                      onChange={(e) => setVcardOrg(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                  <div>
                    <label htmlFor="qr-vc-phone" className="block font-medium text-[#ECE5F2]">
                      Phone
                    </label>
                    <input
                      id="qr-vc-phone"
                      type="tel"
                      value={vcardPhone}
                      onChange={(e) => setVcardPhone(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                  <div>
                    <label htmlFor="qr-vc-email" className="block font-medium text-[#ECE5F2]">
                      Email
                    </label>
                    <input
                      id="qr-vc-email"
                      type="email"
                      value={vcardEmail}
                      onChange={(e) => setVcardEmail(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                  <div>
                    <label htmlFor="qr-vc-url" className="block font-medium text-[#ECE5F2]">
                      Website
                    </label>
                    <input
                      id="qr-vc-url"
                      type="url"
                      value={vcardUrl}
                      onChange={(e) => setVcardUrl(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-3 text-xs text-[#ECE5F2]"
                    />
                  </div>
                </div>
              )}

              {qrPayloadState.error && (
                <p role="alert" className="text-[11px] text-rose-400">
                  {qrPayloadState.error}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 border-t border-[#261F2E] pt-4">
                <div>
                  <label htmlFor="qr-fg-color" className="block font-medium text-[#ECE5F2]">
                    Foreground
                  </label>
                  <input
                    id="qr-fg-color"
                    type="color"
                    value={qrFg}
                    onChange={(e) => setQrFg(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                </div>
                <div>
                  <label htmlFor="qr-bg-color" className="block font-medium text-[#ECE5F2]">
                    Background
                  </label>
                  <input
                    id="qr-bg-color"
                    type="color"
                    value={qrBg}
                    onChange={(e) => setQrBg(e.target.value)}
                    className="mt-1.5 h-9 w-full cursor-pointer rounded border border-[#261F2E] bg-transparent"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="qr-size-range">Export Size</label>
                  <span className="font-mono text-[#D4A5FF] tabular-nums">{qrSize}×{qrSize}px</span>
                </div>
                <input
                  id="qr-size-range"
                  type="range"
                  min={160}
                  max={1024}
                  step={32}
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#E288B8]"
                />
              </div>
            </div>
          </div>
        );

      case 'text-styler':
        return (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#261F2E] bg-[#16121B] p-4 sm:p-5">
              <label htmlFor="text-styler-input" className="block text-xs font-medium text-[#ECE5F2]">
                Input text
              </label>
              <input
                id="text-styler-input"
                type="text"
                value={styledInput}
                onChange={(e) => setStyledInput(e.target.value)}
                placeholder="Type text to transform…"
                className="mt-2 h-11 w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] px-4 text-sm text-[#ECE5F2] focus:border-[#D4A5FF] focus:outline-none"
              />
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#9C92A6]">
                Note: styled Unicode characters may not render consistently across all devices or operating systems, and screen readers may pronounce them letter by letter. Use sparingly for short headings or bios.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {TEXT_STYLE_VARIANTS.map((variant) => {
                const transformed = variant.transform(styledInput || 'Preview');
                return (
                  <div
                    key={variant.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#261F2E] bg-[#16121B] p-4 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#9C92A6]">{variant.name}</p>
                      <p className="mt-1 truncate text-base text-[#ECE5F2]">{transformed}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(transformed, variant.name)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#261F2E] bg-[#0B0A0F] text-[#D4A5FF] hover:border-[#D4A5FF]/60"
                      aria-label={`Copy ${variant.name} text`}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case 'daily-challenge':
      default:
        return (
          <div className="max-w-3xl rounded-xl border border-[#261F2E] bg-[#16121B] p-5 sm:p-6 space-y-5">
            <div>
              <p className="text-xs font-medium text-[#D4A5FF]">
                {daily.displayDate} · {daily.prompt.category} · ~{daily.prompt.estimatedMinutes} min
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#ECE5F2]">
                {daily.prompt.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#9C92A6]">
                {daily.prompt.brief}
              </p>
              <p className="mt-3 text-xs text-[#ECE5F2]">
                Optional constraint:{' '}
                <span className="text-[#9C92A6]">{daily.prompt.constraint}</span>
              </p>
            </div>

            <div className="border-t border-[#261F2E] pt-5 space-y-3">
              <label htmlFor="daily-scratchpad" className="block text-xs font-medium text-[#ECE5F2]">
                Optional Scratchpad Notes (saved only in this browser)
              </label>
              <textarea
                id="daily-scratchpad"
                rows={4}
                value={challengeNote}
                onChange={(e) => {
                  const val = e.target.value;
                  setChallengeNote(val);
                  try {
                    localStorage.setItem(noteKey, val);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="Jot down layout ideas, color ratios, or links to drafts…"
                className="w-full rounded-lg border border-[#261F2E] bg-[#0B0A0F] p-3 text-xs text-[#ECE5F2] placeholder:text-[#9C92A6] focus:border-[#D4A5FF] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !challengeDone;
                    setChallengeDone(next);
                    try {
                      localStorage.setItem(doneKey, next ? 'true' : 'false');
                    } catch {
                      // ignore
                    }
                  }}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                    challengeDone
                      ? 'bg-[#D4A5FF] text-[#0B0A0F]'
                      : 'btn-mauve-primary'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {challengeDone ? 'Completed today' : 'Mark note done'}
                </button>
                <span className="text-[11px] text-[#9C92A6]">
                  No streaks, no scores — just one calm prompt per day.
                </span>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-5">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[#9C92A6]">
          <li>
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#ECE5F2]">
              Home
            </button>
          </li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li>
            <button
              type="button"
              onClick={() => onNavigate('/creative-lab')}
              className="hover:text-[#ECE5F2]"
            >
              Creative Lab
            </button>
          </li>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <li className="text-[#ECE5F2] font-medium">{tool.title}</li>
        </ol>
      </nav>

      <div className="flex flex-col gap-4 border-b border-[#261F2E] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#ECE5F2] sm:text-3xl">
            {tool.title}
          </h1>
          <p className="mt-2 text-sm text-[#9C92A6] sm:text-base">{tool.description}</p>
        </div>
        <PrivacyBadge label={tool.privacyLabel} />
      </div>

      <div className="mt-6">{renderContent()}</div>
    </div>
  );
}
