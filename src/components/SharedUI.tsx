import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Eraser, RotateCcw, Trash2, Check, Volume2, VolumeX } from 'lucide-react';
import { sound } from '../engine/sound';

// =========================================================================
// QR Code Component (offline, zero external APIs)
// =========================================================================
export const QrCodeDisplay: React.FC<{ value: string; size?: number; className?: string }> = ({
  value,
  size = 180,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#282339', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (mounted) setDataUrl(url);
      })
      .catch(() => {
        if (mounted) setDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-[#FFFFFF] border-2 border-[#282339] rounded-xl font-mono text-xs text-[#282339]/60 ${className}`}
        style={{ width: size, height: size }}
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="Room join QR code"
      width={size}
      height={size}
      className={`rounded-xl border-2 border-[#282339] bg-white p-1.5 ${className}`}
      referrerPolicy="no-referrer"
    />
  );
};

// =========================================================================
// Server-Authoritative Countdown Timer
// =========================================================================
export function useCountdown(
  endsAt: number | null | undefined,
  paused: boolean,
  pausedRemainingMs: number | null | undefined
): number {
  const [remainingMs, setRemainingMs] = useState<number>(0);

  useEffect(() => {
    const compute = () => {
      if (paused) {
        return Math.max(0, pausedRemainingMs ?? 0);
      }
      if (!endsAt) return 0;
      return Math.max(0, endsAt - Date.now());
    };
    setRemainingMs(compute());
    if (paused || !endsAt) return;
    const id = window.setInterval(() => {
      const next = compute();
      setRemainingMs(next);
      if (next <= 0) window.clearInterval(id);
    }, 200);
    return () => window.clearInterval(id);
  }, [endsAt, paused, pausedRemainingMs]);

  return remainingMs;
}

export const CountdownTimer: React.FC<{
  endsAt: number | null | undefined;
  paused?: boolean;
  pausedRemainingMs?: number | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ endsAt, paused = false, pausedRemainingMs = null, size = 'md', className = '' }) => {
  const ms = useCountdown(endsAt, paused, pausedRemainingMs);
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const urgent = !paused && endsAt != null && totalSec > 0 && totalSec <= 10;

  const sizeClass =
    size === 'xl'
      ? 'text-5xl sm:text-7xl px-6 py-3'
      : size === 'lg'
        ? 'text-3xl sm:text-5xl px-5 py-2'
        : size === 'sm'
          ? 'text-base px-3 py-1'
          : 'text-2xl px-4 py-1.5';

  return (
    <div
      className={`inline-flex items-center gap-2 font-mono font-bold tabular-nums border-2 border-[#282339] rounded-xl shadow-[3px_3px_0px_#282339] ${sizeClass} ${
        paused
          ? 'bg-[#FAF0B8] text-[#282339]'
          : urgent
            ? 'bg-[#F8DCD6] text-[#282339]'
            : 'bg-white text-[#282339]'
      } ${className}`}
      aria-live="polite"
    >
      <span>
        {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </span>
      {paused && (
        <span className="text-xs font-display font-bold uppercase tracking-wider text-[#282339]/80">
          Paused
        </span>
      )}
    </div>
  );
};

// =========================================================================
// Confetti Burst Canvas (lightweight, zero external libs)
// =========================================================================
export const ConfettiBurst: React.FC<{ active: boolean; durationMs?: number }> = ({
  active,
  durationMs = 4200,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const colors = ['#7655B5', '#D9ED9D', '#EAAE71', '#E6DBFA', '#DCEAF9', '#F8DCD6', '#282339'];

    const particles = Array.from({ length: 120 }, () => ({
      x: width * 0.5 + (Math.random() - 0.5) * width * 0.35,
      y: height * 0.25 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 11 - 4,
      w: Math.random() * 10 + 6,
      h: Math.random() * 6 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
    }));

    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      const fade = elapsed > durationMs - 800 ? Math.max(0, (durationMs - elapsed) / 800) : 1;
      ctx.globalAlpha = fade;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.32;
        p.vx *= 0.99;
        p.rot += p.vrot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#282339';
        ctx.lineWidth = 1;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < durationMs) {
        raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, durationMs]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-50"
      aria-hidden="true"
    />
  );
};

// =========================================================================
// Touch-Friendly Drawing Canvas (Reusable Legacy Utility)
// =========================================================================
const PALETTE = ['#282339', '#7655B5', '#D9534F', '#2E86AB', '#2B9348', '#EAAE71', '#F06292'];

export const DrawingCanvas: React.FC<{
  onSubmit: (dataUrl: string) => void;
  disabled?: boolean;
  submitLabel?: string;
}> = ({ onSubmit, disabled = false, submitLabel = 'Submit Drawing' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<string[]>([]);

  const [color, setColor] = useState('#282339');
  const [eraser, setEraser] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [canUndo, setCanUndo] = useState(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [canvas.toDataURL('image/jpeg', 0.65)];
  }, []);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCoords(e);
    lastPointRef.current = pt;

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.fillStyle = eraser ? '#FFFFFF' : color;
      ctx.arc(pt.x, pt.y, (eraser ? strokeWidth * 3 : strokeWidth) / 2, 0, Math.PI * 2);
      ctx.fill();
      setHasInk(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const pt = getCoords(e);
    const last = lastPointRef.current;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && last) {
      ctx.beginPath();
      ctx.strokeStyle = eraser ? '#FFFFFF' : color;
      ctx.lineWidth = eraser ? strokeWidth * 3 : strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      historyRef.current.push(canvas.toDataURL('image/jpeg', 0.65));
      if (historyRef.current.length > 20) historyRef.current.shift();
      setCanUndo(historyRef.current.length > 1);
    }
  };

  const handleUndo = () => {
    if (historyRef.current.length <= 1) return;
    historyRef.current.pop();
    const prev = historyRef.current[historyRef.current.length - 1];
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !prev) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = prev;
    setCanUndo(historyRef.current.length > 1);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [canvas.toDataURL('image/jpeg', 0.65)];
    setCanUndo(false);
    setHasInk(false);
  };

  const handleSubmit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Compress to ~30-50KB JPEG for fast Supabase / localStorage transfer
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    onSubmit(dataUrl);
  };

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl border-2 border-[#282339] shadow-[3px_3px_0px_#282339] overflow-hidden bg-white touch-none">
        <canvas
          ref={canvasRef}
          width={560}
          height={400}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full aspect-[7/5] cursor-crosshair block"
          aria-label="Drawing canvas"
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => {
                setColor(hex);
                setEraser(false);
              }}
              aria-label={`Select color ${hex}`}
              className={`w-8 h-8 rounded-full border-2 border-[#282339] transition-transform ${
                !eraser && color === hex ? 'scale-110 ring-2 ring-[#7655B5] ring-offset-1' : ''
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStrokeWidth((w) => (w === 5 ? 10 : w === 10 ? 3 : 5))}
            className="sq-btn bg-white px-2.5 py-1.5 text-xs"
            title="Brush size"
          >
            Brush: {strokeWidth}px
          </button>
          <button
            type="button"
            onClick={() => setEraser((v) => !v)}
            className={`sq-btn px-2.5 py-1.5 text-xs ${eraser ? 'bg-[#D9ED9D]' : 'bg-white'}`}
            aria-pressed={eraser}
          >
            <Eraser className="w-4 h-4" />
            Eraser
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo || disabled}
            className="sq-btn bg-white px-2.5 py-1.5 text-xs"
          >
            <RotateCcw className="w-4 h-4" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            className="sq-btn bg-[#F8DCD6] px-2.5 py-1.5 text-xs"
          >
            <Trash2 className="w-4 h-4" />
            Clear
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={handleSubmit}
        disabled={disabled || !hasInk}
        className="sq-btn w-full bg-[#7655B5] text-white py-3.5 text-base"
      >
        <Check className="w-5 h-5" />
        {submitLabel}
      </button>
    </div>
  );
};

// =========================================================================
// Progress Bar
// =========================================================================
export const ProgressBar: React.FC<{
  value: number;
  max?: number;
  color?: string;
  height?: string;
  className?: string;
}> = ({ value, max = 100, color = '#7655B5', height = 'h-3.5', className = '' }) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`w-full ${height} rounded-full border-2 border-[#282339] bg-white overflow-hidden ${className}`}
    >
      <div
        className="h-full transition-all duration-300 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  );
};

// =========================================================================
// Sound Toggle Button
// =========================================================================
export const SoundToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [muted, setMuted] = useState(sound.isMuted());
  return (
    <button
      type="button"
      onClick={() => setMuted(sound.toggleMute())}
      className={`sq-btn bg-white px-3 py-1.5 text-xs ${className}`}
      aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
    >
      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      {muted ? 'Muted' : 'Sound'}
    </button>
  );
};

// =========================================================================
// Format Duration Utility
// =========================================================================
export function formatElapsed(ms: number | null | undefined): string {
  if (ms == null || ms < 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((ms % 1000) / 100);
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}.${tenths}s`;
  return `${secs}.${tenths}s`;
}
