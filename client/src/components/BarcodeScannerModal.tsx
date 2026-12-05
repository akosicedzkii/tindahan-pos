import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, ImageUp, Keyboard, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Modal } from './Modal';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
  continuous?: boolean;
  lastScanMessage?: string | null;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046.5;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {
    // Ignore audio errors
  }
  if (navigator.vibrate) {
    navigator.vibrate(70);
  }
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  title = 'Scan Barcode / QR Code',
  continuous = false,
  lastScanMessage = null,
}: BarcodeScannerModalProps) {
  const rawId = useId().replace(/:/g, '');
  const readerId = `qr-reader-${rawId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    const startScanner = async () => {
      try {
        const html5Qr = new Html5Qrcode(readerId);
        scannerRef.current = html5Qr;

        await html5Qr.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 170 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (cancelled) return;
            const now = Date.now();
            if (
              lastCodeRef.current.code === decodedText &&
              now - lastCodeRef.current.time < 1600
            ) {
              return;
            }
            lastCodeRef.current = { code: decodedText, time: now };
            playBeep();
            onDetected(decodedText.trim());
            if (!continuous) {
              onClose();
            }
          },
          () => {
            // Ignore per-frame decode misses
          }
        );

        if (!cancelled) {
          setCameraReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          setCameraError(
            msg.includes('NotAllowedError') || msg.includes('Permission')
              ? 'Camera permission denied. Allow camera access in your browser, or use manual entry / image upload below.'
              : 'Camera unavailable on this device or requires HTTPS on mobile LAN. You can still type a barcode or upload a QR/barcode image below.'
          );
        }
      }
    };

    const timer = setTimeout(startScanner, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const qr = scannerRef.current;
      scannerRef.current = null;
      if (qr) {
        qr.stop()
          .then(() => qr.clear())
          .catch(() => {});
      }
    };
  }, [open, readerId, continuous, onDetected, onClose]);

  const handleImageScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const qr = scannerRef.current ?? new Html5Qrcode(readerId);
      const result = await qr.scanFile(file, true);
      playBeep();
      onDetected(result.trim());
      if (!continuous) onClose();
    } catch {
      setCameraError('Could not detect a barcode or QR code in that image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    playBeep();
    onDetected(trimmed);
    setManualCode('');
    if (!continuous) onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
          <div id={readerId} className="min-h-[240px] w-full" />
          {!cameraReady && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-900/90 text-white">
              <Camera className="h-8 w-8 animate-pulse text-teal-400" />
              <p className="text-sm">Starting phone camera...</p>
            </div>
          )}
        </div>

        {lastScanMessage && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm font-medium text-teal-900"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700" />
            <span>{lastScanMessage}</span>
          </div>
        )}

        {cameraError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{cameraError}</span>
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-2">
          <label htmlFor={`${readerId}-manual`} className="flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <Keyboard className="h-4 w-4" />
            Manual Barcode / QR Code Entry
          </label>
          <div className="flex gap-2">
            <input
              id={`${readerId}-manual`}
              name="manual_barcode"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. 4807770270017 or SARI-ICE-01"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-[48px] flex-1 rounded-xl border border-stone-300 px-3.5 text-sm focus:border-teal-600 focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Use
            </button>
          </div>
        </form>

        <div className="flex items-center justify-between border-t border-stone-200 pt-3">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
            <ImageUp className="h-4 w-4" />
            <span>Scan from Photo</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageScan}
              className="sr-only"
            />
          </label>

          {continuous && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-stone-900 px-4 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Done Scanning
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
