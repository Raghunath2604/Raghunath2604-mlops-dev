import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Check, Copy, Info, WifiOff, X } from 'lucide-react';

const MODEL_EXTS = [
  '.onnx', '.pt', '.pth', '.tflite', '.engine',
  '.hef', '.rknn', '.gguf', '.safetensors', '.mlpackage', '.xml',
];

const HTTP_ERRORS = {
  400: 'Invalid request parameters. Check your inputs and try again.',
  401: 'Session expired or API key missing. Sign in again to continue.',
  402: 'Plan quota reached. Upgrade your plan in Console Settings.',
  403: 'Permission denied. Your role does not allow this action.',
  404: 'Requested resource was not found on the control plane.',
  409: 'A conflicting operation is already active. Refresh and retry.',
  413: 'Artifact exceeds upload size limits. Use bsdiff4 delta compression.',
  422: 'Validation failed. Review input values before resubmitting.',
  429: 'Rate limit reached. Wait a moment and retry.',
  500: 'Control plane encountered an internal error. Retry or check /status.',
  502: 'Gateway received an invalid upstream response. Retry shortly.',
  503: 'Service temporarily unavailable. Retry shortly.',
  504: 'Request timed out waiting for the control plane.',
};

const GRPC_ERRORS = {
  INVALID_ARGUMENT: 'Invalid request argument. Verify input formats.',
  UNAUTHENTICATED: 'Authentication required. Sign in again.',
  PERMISSION_DENIED: 'Permission denied for this workspace.',
  NOT_FOUND: 'Requested resource was not found.',
  RESOURCE_EXHAUSTED: 'Rate limit or quota exceeded.',
  UNAVAILABLE: 'Service temporarily unreachable.',
  DEADLINE_EXCEEDED: 'Operation timed out. Retry shortly.',
  INTERNAL: 'Unexpected server error occurred.',
};

export function translateApiError(err, fallback = 'Unable to complete request.') {
  const status = err?.status || 0;
  const code = String(err?.code || err?.grpc_code || '').toUpperCase();
  const requestId = err?.requestId || err?.request_id || '';
  const msg =
    (code && GRPC_ERRORS[code]) ||
    (status && HTTP_ERRORS[status]) ||
    err?.message ||
    fallback;
  return {
    code: code || (status ? `HTTP_${status}` : 'REQUEST_ERROR'),
    message: msg,
    requestId,
  };
}

export function validateEmail(v) {
  const s = String(v || '').trim();
  if (!s) return 'Email address is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) {
    return 'Enter a valid work email (for example: ops@company.com).';
  }
  return '';
}

export function validateModelFilename(name) {
  const s = String(name || '').trim().toLowerCase();
  if (!s) return 'Model filename is required.';
  if (!MODEL_EXTS.some((ext) => s.endsWith(ext))) {
    return `Unsupported model format. Allowed: ${MODEL_EXTS.join(', ')}`;
  }
  return '';
}

export function LoadingSpinner({ className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-3.5 w-3.5 rounded-full border-2 border-current border-r-transparent animate-spin ${className}`}
    />
  );
}

export function SkeletonRow({ height = '44px', className = '' }) {
  return (
    <div
      className={`mlops-skeleton w-full ${className}`}
      style={{ height }}
      aria-hidden="true"
    />
  );
}

export function ErrorBanner({ error, onDismiss }) {
  const [copied, setCopied] = useState(false);
  if (!error) return null;
  const info = typeof error === 'string'
    ? { code: 'ERROR', message: error, requestId: '' }
    : error;

  const handleCopy = () => {
    if (!info.requestId) return;
    navigator.clipboard?.writeText(info.requestId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[rgba(168,32,13,0.28)] bg-[#FDE2DD] px-3.5 py-2.5 text-xs text-[#A8200D]"
    >
      <div className="leading-relaxed">
        <span className="font-mono-tech text-[10.5px] font-bold mr-2">{info.code}</span>
        <span>{info.message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {info.requestId && (
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[rgba(13,15,18,0.22)] bg-white px-2 py-1 font-mono-tech text-[10.5px] text-[#0D0F12] cursor-pointer hover:border-[#0D0F12]"
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            {copied ? 'Copied' : `ID: ${info.requestId}`}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="text-[#A8200D]/70 hover:text-[#A8200D] cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

const ToastContext = createContext({ pushToast: () => {} });

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message, type = 'ok') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => dismiss(id), type === 'err' ? 5000 : 3200);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-4 z-[9999] flex flex-col gap-2 max-w-[360px] w-[calc(100vw-32px)] pointer-events-none"
      >
        {toasts.map((t) => {
          const isErr = t.type === 'err';
          const isWarn = t.type === 'warn';
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-black/14 bg-white px-3.5 py-2.5 shadow-lg text-xs text-[#111214]"
            >
              <span
                className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono-tech text-[10px] font-bold ${
                  isErr
                    ? 'bg-[#FDE2DD] text-[#A8200D]'
                    : isWarn
                    ? 'bg-[#FEF1D8] text-[#8C4706]'
                    : 'bg-[#DFF3E4] text-[#135D33]'
                }`}
              >
                {isErr ? <X size={11} /> : isWarn ? <Info size={11} /> : <Check size={11} />}
              </span>
              <span className="flex-1 leading-relaxed">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="text-[#565A63] hover:text-[#111214] cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  useEffect(() => {
    const onOff = () => setOffline(true);
    const onOn = () => setOffline(false);
    window.addEventListener('offline', onOff);
    window.addEventListener('online', onOn);
    return () => {
      window.removeEventListener('offline', onOff);
      window.removeEventListener('online', onOn);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="fixed top-0 inset-x-0 z-[9998] flex items-center justify-center gap-2 bg-[#0D0F12] border-b border-white/20 text-[#F1EFE8] px-4 py-2 text-xs"
    >
      <WifiOff size={13} className="text-[#F1EFE8] shrink-0" />
      <span>Offline &mdash; live telemetry polling is paused until connectivity returns.</span>
    </div>
  );
}
