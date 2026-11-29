import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { AlertCircle, Camera, ImageUp, QrCode, X } from 'lucide-react';
import { decodeBarcodeFromImageUrl } from '../services/offlineScanner';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState('Point camera at product barcode or QR code');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCameraError(null);
    setStatusNote('Point camera at product barcode or QR code');

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera unavailable here. Upload a barcode photo below instead.');
        return;
      }

      try {
        const reader = new BrowserMultiFormatReader();
        const videoEl = videoRef.current;
        if (!videoEl || cancelled) return;

        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoEl,
          (result) => {
            if (cancelled) return;
            const txt = result?.getText()?.trim();
            if (txt) {
              controls.stop();
              controlsRef.current = null;
              onDetected(txt);
              onClose();
            }
          }
        );

        if (cancelled) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission was denied or no rear camera was found. You can still upload a barcode photo below.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      BrowserMultiFormatReader.releaseAllStreams();
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    setStatusNote('Decoding barcode offline...');

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const code = await decodeBarcodeFromImageUrl(reader.result);
      if (code) {
        onDetected(code);
        onClose();
      } else {
        setCameraError('No barcode or QR code found in that photo. Try a sharper angle.');
        setStatusNote('Point camera at product barcode or QR code');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      className="absolute inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Offline barcode and QR scanner"
    >
      <div className="w-full rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="h-4.5 w-4.5 text-[#0F766E] dark:text-teal-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Offline Barcode Scanner
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Works 100% offline for serial numbers &amp; UPC/EAN codes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
            {!cameraError && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 border-2 border-teal-400/70 rounded-xl"
              />
            )}
            {cameraError && (
              <div className="absolute inset-0 bg-slate-900/95 p-4 flex flex-col items-center justify-center text-center gap-2">
                <Camera className="h-7 w-7 text-slate-400" />
                <p className="text-xs text-slate-300 max-w-xs">{cameraError}</p>
              </div>
            )}
          </div>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            {statusNote}
          </p>

          {cameraError && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>Tip: You can snap a clear photo of the box label below.</span>
            </div>
          )}

          <label className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
            <ImageUp className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
            <span>Scan from Barcode Photo</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
