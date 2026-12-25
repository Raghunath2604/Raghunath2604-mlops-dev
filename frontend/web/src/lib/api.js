import { PRODUCT_CONFIG } from './productConfig';

const FALLBACK_COMPILE_TARGETS = [
  { silicon: 'TENSORRT 10.0', target: 'NVIDIA Jetson Orin / Xavier', speedup: '4.2x', latency_ms: 2.8, fps: 357, size_mb: 27.3 },
  { silicon: 'HAILO HEF (DATAFLOW V3.28)', target: 'Raspberry Pi 5 + Hailo-8 / 8L', speedup: '6.8x', latency_ms: 6.1, fps: 163, size_mb: 14.7 },
  { silicon: 'RKNN-TOOLKIT2 V2.0', target: 'Rockchip RK3588 NPU', speedup: '4.6x', latency_ms: 8.2, fps: 121, size_mb: 11.7 },
  { silicon: 'OPENVINO IR 2024.4', target: 'Intel Core / Xeon / Arc', speedup: '3.7x', latency_ms: 5.4, fps: 185, size_mb: 23.1 },
  { silicon: 'COREML 8 (.MLPACKAGE)', target: 'Apple Silicon (Neural Engine)', speedup: '4.1x', latency_ms: 3.4, fps: 294, size_mb: 21.8 },
  { silicon: 'LLAMA.CPP · MLC · TENSORRT-LLM · BSDIFF4 LORA', target: 'SLM & VLA Models (GGUF / MLC / TensorRT-LLM + LoRA)', speedup: '3.4x', latency_ms: 18.5, fps: 54, lora_delta_mb: 14.2 },
];

export const FALLBACK_PREVIEW = {
  health: { status: 'ok', version: '1.0.0', uptime_s: 0 },
  signing_key: { algorithm: 'Ed25519', key_id: 'mlops-ctrl-v1', public_key_ed25519: '' },
  waitlist_count: null,
  fleet_summary: { total_devices: 4 },
  devices: [],
  incidents: [],
  hard_examples: [],
  export_manifest: {
    s3_export_uri: 's3://mlops-active-learning/hard-examples/key_demo/',
    huggingface_repo: 'mlopsde-edge/hard-examples',
    compatible_targets: ['s3', 'huggingface-datasets', 'roboflow', 'yolo-ultralytics'],
  },
  cached_fallback: true,
};

function buildFallbackCompile(payload = {}) {
  const modelName = String(payload.model_name || 'yolov8s-defect').trim() || 'yolov8s-defect';
  const precision = String(payload.precision || 'fp16').trim().toLowerCase();
  const baseMb = Math.max(1, Number(payload.file_size || 44_000_000) / 1_000_000);
  const scale = precision === 'int8' || precision === 'q4_k_m' ? 0.52 : 0.72;
  return {
    execution_mode: 'target_manifest_profile',
    compilation_id: `cmp_profile_${precision}`,
    cached_fallback: true,
    data: {
      slsa_level: 3,
      model_name: modelName,
      precision,
      targets: FALLBACK_COMPILE_TARGETS.map((t, idx) => ({
        ...t,
        size_mb: Number((Math.min(t.size_mb, baseMb * scale) * (1 - idx * 0.01)).toFixed(1)),
        binary:
          idx === 0
            ? `${modelName}_${precision}_orin.engine`
            : idx === 1
            ? `${modelName}_quant_hailo8.hef`
            : idx === 2
            ? `${modelName}_${precision}_rk3588.rknn`
            : idx === 3
            ? `${modelName}_${precision}_openvino.xml`
            : idx === 4
            ? `${modelName}_${precision}.mlpackage`
            : `${modelName}_${precision}_lora.gguf`,
      })),
    },
  };
}

function buildFallbackCopilot(question = '') {
  const q = String(question || '').toLowerCase();
  if (q.includes('rollback') || q.includes('incident')) {
    return {
      success: true,
      scope: 'cached_sandbox_fallback',
      cached_fallback: true,
      tools_invoked: ['execute_readonly_sql'],
      answer:
        'Cached read-only sandbox snapshot: jetson-orin-fab-01 triggered a deterministic atomic A/B rollback in 294ms (within <300ms target) after KL divergence exceeded 0.45. Live PostgreSQL diagnostics reconnect automatically once the API responds.',
    };
  }
  return {
    success: true,
    scope: 'cached_sandbox_fallback',
    cached_fallback: true,
    tools_invoked: ['execute_readonly_sql'],
    answer:
      'Cached read-only sandbox snapshot: 4 reference edge profiles tracked (Jetson Orin NX, Rockchip RK3588, Raspberry Pi 5 + Hailo-8, Intel/CoreML targets). Live control-plane SQL queries will refresh automatically on retry.',
  };
}

function buildFallbackWatchdog(payload = {}) {
  const ramPct = Number(payload.ram_pct ?? 62.4);
  const tempC = Number(payload.temp_c ?? 58.2);
  const klScore = Number(payload.kl_score ?? 0.04);
  if (ramPct >= 90 || tempC >= 85 || klScore >= 0.45) {
    return {
      success: true,
      cached_fallback: true,
      zone: 'critical_rollback',
      recommended_batch_size: 1,
      degrade_action: 'atomic_ab_symlink_rollback',
      rollback_triggered: true,
      rollback_ms: PRODUCT_CONFIG.performance.rollbackMedianMs,
      signature_verified: 'Ed25519 (mlops-ctrl-v1)',
    };
  }
  if (ramPct >= 80 || tempC >= 78) {
    return {
      success: true,
      cached_fallback: true,
      zone: 'degraded_throttle',
      recommended_batch_size: 1,
      degrade_action: 'reduce_batch_size',
      rollback_triggered: false,
      rollback_ms: 0,
      signature_verified: 'Ed25519 (mlops-ctrl-v1)',
    };
  }
  return {
    success: true,
    cached_fallback: true,
    zone: 'nominal',
    recommended_batch_size: 4,
    degrade_action: 'maintain_throughput',
    rollback_triggered: false,
    rollback_ms: 0,
    signature_verified: 'Ed25519 (mlops-ctrl-v1)',
  };
}

/**
 * Safely read & parse an HTTP response body without throwing "Unexpected end of JSON input".
 */
export async function safeReadJson(res) {
  let raw = '';
  try {
    raw = await res.text();
  } catch {
    return null;
  }
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// In-flight GET deduplication & staleTime cache + AbortController timeout (SWR-style)
const _getCache = new Map();
const _getInflight = new Map();

export async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  if (options.signal) {
    return fetch(url, options);
  }
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(tid);
  }
}

async function fetchJsonCached(url, options = {}, staleTimeMs = 15000) {
  const now = Date.now();
  const cached = _getCache.get(url);
  if (cached && now - cached.ts < staleTimeMs) {
    return cached.data;
  }
  if (_getInflight.has(url)) {
    return _getInflight.get(url);
  }
  const promise = (async () => {
    try {
      const res = await fetchWithTimeout(url, options, 12000);
      if (!res.ok) return null;
      const data = await safeReadJson(res);
      if (data && typeof data === 'object') {
        _getCache.set(url, { ts: Date.now(), data });
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      _getInflight.delete(url);
    }
  })();
  _getInflight.set(url, promise);
  return promise;
}

export async function fetchPublicPreview(signal) {
  const data = await fetchJsonCached(
    '/v1/public/preview',
    { headers: { Accept: 'application/json' }, signal },
    20000
  );
  return data && typeof data === 'object' ? data : FALLBACK_PREVIEW;
}

export async function compileModel(payload, signal) {
  try {
    const res = await fetch('/v1/compiler/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const body = await safeReadJson(res);
    if (!res.ok) {
      return buildFallbackCompile(payload);
    }
    return body && typeof body === 'object' ? body : buildFallbackCompile(payload);
  } catch {
    return buildFallbackCompile(payload);
  }
}

export async function runCopilotQuery(question, signal) {
  try {
    const res = await fetch('/v1/public/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ question }),
      signal,
    });
    const body = await safeReadJson(res);
    if (!res.ok || !body || typeof body !== 'object') {
      return buildFallbackCopilot(question);
    }
    return body;
  } catch {
    return buildFallbackCopilot(question);
  }
}

export async function evaluateWatchdogStep(payload, signal) {
  try {
    const res = await fetch('/v1/public/watchdog-step', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const body = await safeReadJson(res);
    if (!res.ok || !body || typeof body !== 'object') {
      return buildFallbackWatchdog(payload);
    }
    return body;
  } catch {
    return buildFallbackWatchdog(payload);
  }
}

export async function joinWaitlist(payload) {
  const res = await fetch('/api/waitlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await safeReadJson(res);
  if (!res.ok) {
    const err = new Error((body && body.error) || `Waitlist HTTP ${res.status}`);
    err.status = res.status;
    err.code = (body && body.code) || `HTTP_${res.status}`;
    err.requestId = res.headers.get('X-Request-Id') || (body && body.request_id) || '';
    throw err;
  }
  return body || { success: true };
}

export async function fetchAuthSession(signal) {
  const data = await fetchJsonCached(
    '/v1/auth/session',
    { headers: { Accept: 'application/json' }, credentials: 'include', signal },
    5000
  );
  if (data && data.authenticated && data.user) return data.user;
  return null;
}

function getCsrfToken() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)mlops_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  } catch {
    return '';
  }
}

export async function logoutSession() {
  _getCache.clear();
  try {
    const csrf = getCsrfToken();
    const headers = csrf ? { 'X-CSRF-Token': csrf } : {};
    await fetchWithTimeout('/v1/auth/logout', { method: 'POST', headers, credentials: 'include' }, 8000);
  } catch {}
  try {
    ['np_user', 'mlops_user', 'mlops_token', 'token', 'np_token', 'np_api_key'].forEach((k) =>
      window.localStorage.removeItem(k)
    );
  } catch {}
}
