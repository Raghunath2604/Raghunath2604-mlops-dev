import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Layers, Play, Sparkles } from 'lucide-react';
import { compileModel } from '../lib/api';
import { ErrorBanner, LoadingSpinner, SkeletonRow, translateApiError, useToast } from './uiFeedback';

const PRESET_MODELS = [
  {
    id: 'vision',
    label: 'yolov8s-defect.onnx',
    model_name: 'yolov8s-defect',
    filename: 'yolov8s-defect.onnx',
    precision: 'fp16',
    file_size: 44_000_000,
  },
  {
    id: 'qwen',
    label: 'qwen2.5-1.5b-instruct.gguf',
    model_name: 'qwen2.5-1.5b-instruct',
    filename: 'qwen2.5-1.5b-instruct.gguf',
    precision: 'q4_k_m',
    file_size: 980_000_000,
  },
  {
    id: 'phi',
    label: 'phi-3.5-vision-lora.safetensors',
    model_name: 'phi-3.5-vision-lora',
    filename: 'phi-3.5-vision-lora.safetensors',
    precision: 'int8',
    file_size: 1_900_000_000,
  },
];

const DEFAULT_COMPILE_RESULT = {
  execution_mode: 'target_manifest_profile',
  compilation_id: 'cmp_profile_fp16',
  data: {
    slsa_level: 3,
    targets: [
      { silicon: 'TENSORRT 10.0', target: 'NVIDIA Jetson Orin / Xavier', speedup: '4.2x', latency_ms: 2.8, fps: 357, size_mb: 27.3, binary: 'yolov8s-defect_fp16_orin.engine' },
      { silicon: 'HAILO HEF (DATAFLOW V3.28)', target: 'Raspberry Pi 5 + Hailo-8 / 8L', speedup: '6.8x', latency_ms: 6.1, fps: 163, size_mb: 14.7, binary: 'yolov8s-defect_quant_hailo8.hef' },
      { silicon: 'RKNN-TOOLKIT2 V2.0', target: 'Rockchip RK3588 NPU', speedup: '4.6x', latency_ms: 8.2, fps: 121, size_mb: 11.7, binary: 'yolov8s-defect_fp16_rk3588.rknn' },
      { silicon: 'OPENVINO IR 2024.4', target: 'Intel Core / Xeon / Arc', speedup: '3.7x', latency_ms: 5.4, fps: 185, size_mb: 23.1, binary: 'yolov8s-defect_fp16_openvino.xml' },
      { silicon: 'COREML 8 (.MLPACKAGE)', target: 'Apple Silicon (Neural Engine)', speedup: '4.1x', latency_ms: 3.4, fps: 294, size_mb: 21.8, binary: 'yolov8s-defect_fp16.mlpackage' },
      { silicon: 'LLAMA.CPP · MLC · TENSORRT-LLM · BSDIFF4 LORA', target: 'SLM & VLA Models (GGUF / MLC / TensorRT-LLM + LoRA)', speedup: '3.4x', latency_ms: 18.5, fps: 54, lora_delta_mb: 14.2, binary: 'yolov8s-defect_q4_k_m_lora.gguf' },
    ],
  },
};

export function MultiSiliconPreview({ standalone = false }) {
  const [selectedPreset, setSelectedPreset] = useState(PRESET_MODELS[0]);
  const [precision, setPrecision] = useState('fp16');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(DEFAULT_COMPILE_RESULT);
  const [error, setError] = useState(null);
  const [highlightedTarget, setHighlightedTarget] = useState('');
  const sectionRef = useRef(null);
  const compileSeqRef = useRef(0);
  const { pushToast } = useToast();

  const handleCompile = async (preset = selectedPreset, prec = precision, userTriggered = false) => {
    const seq = ++compileSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const resp = await compileModel({
        model_name: preset.model_name,
        filename: preset.filename,
        precision: prec,
        file_size: preset.file_size,
      });
      if (seq !== compileSeqRef.current) return;
      setResult(resp);
      if (userTriggered) {
        pushToast(`Compiled ${preset.model_name} (${prec.toUpperCase()}) across ${(resp?.data?.targets || []).length} targets`, 'ok');
      }
    } catch (err) {
      if (seq !== compileSeqRef.current) return;
      setError(translateApiError(err, 'Compiler invocation failed'));
    } finally {
      if (seq === compileSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const onBoardSelect = (ev) => {
      const { presetId, targetMatch } = ev.detail || {};
      const nextPreset = PRESET_MODELS.find((m) => m.id === presetId) || PRESET_MODELS[0];
      setSelectedPreset(nextPreset);
      setPrecision(nextPreset.precision);
      setHighlightedTarget(targetMatch || '');
      handleCompile(nextPreset, nextPreset.precision);
    };
    window.addEventListener('mlops:select-board', onBoardSelect);

    let io = null;
    if (standalone) {
      handleCompile(PRESET_MODELS[0], 'fp16');
    } else if (sectionRef.current && typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            handleCompile(PRESET_MODELS[0], 'fp16');
            io.disconnect();
          }
        },
        { rootMargin: '250px' }
      );
      io.observe(sectionRef.current);
    }

    return () => {
      window.removeEventListener('mlops:select-board', onBoardSelect);
      if (io) io.disconnect();
    };
  }, []);

  const data = result?.data;

  return (
    <section ref={sectionRef} id="compiler" className={`band-white ${standalone ? 'pt-28 pb-20' : 'py-20 md:py-28'} border-b border-[rgba(17,18,20,0.09)]`}>
      <div className="max-w-[1320px] mx-auto px-5 md:px-10">
        {/* Top Clean Open Split Header */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pb-10 border-b border-[rgba(17,18,20,0.09)]"
        >
          <div className="lg:col-span-7 space-y-5">
            <div className="kicker-index">
              Cross-Silicon Auto-Compiler
            </div>

            {standalone ? (
              <h1 className="hero-h font-display font-medium text-[clamp(2.25rem,3.6vw,3.1rem)] leading-[1.04] tracking-[-0.032em] text-[#111214]">
                One source artifact. Six hardware targets.
              </h1>
            ) : (
              <h2 className="font-display font-medium text-[clamp(1.8rem,2.8vw,2.45rem)] leading-[1.06] tracking-[-0.03em] text-[#111214]">
                One source artifact. Six hardware targets.
              </h2>
            )}

            <p className="text-[15.5px] text-[#4D515A] max-w-[600px] leading-relaxed">
              Avoid vendor SDK lock-in across NVIDIA, Hailo, Rockchip, Intel, and Apple boards.
              Dispatch SLSA Level 3 verified TensorRT, HEF, RKNN, OpenVINO IR, CoreML, and 14.2 MB{' '}
              <code className="font-mono-tech text-xs bg-[#F4F3EE] px-1.5 py-0.5 rounded">bsdiff4</code>{' '}
              LoRA updates from one manifest.
            </p>

            {/* Open Presets & Precision Bar */}
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              {PRESET_MODELS.map((preset) => {
                const active = selectedPreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      setPrecision(preset.precision);
                      handleCompile(preset, preset.precision);
                    }}
                    className={`seg-inline px-3 h-9 rounded-[6px] font-mono-tech text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111214] text-white'
                        : 'bg-[#F5F4F0] text-[#4D515A] hover:bg-[#EAE8E3] hover:text-[#111214]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <div className="inline-flex bg-[#F5F4F0] border border-[rgba(17,18,20,0.09)] rounded-[6px] p-0.5 font-mono-tech text-xs">
                {['fp16', 'int8', 'q4_k_m'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPrecision(p);
                      handleCompile(selectedPreset, p);
                    }}
                    className={`seg-inline px-2.5 h-8 rounded-[5px] uppercase cursor-pointer transition-colors ${
                      precision === p ? 'bg-white text-[#111214] font-medium shadow-[0_1px_2px_rgba(17,18,20,0.06)]' : 'text-[#565A63]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleCompile(selectedPreset, precision, true)}
                disabled={loading}
                className="cta-primary !h-9 !px-4 !text-xs disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? <LoadingSpinner /> : <Play size={12} />}
                {loading ? 'Compiling...' : 'Compile Live'}
              </button>
            </div>
          </div>

          {/* Right Curated Isometric Silicon Studio Render */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-end">
            <img
              src="/silicon-cluster.webp"
              alt="Isometric neural processor modules and embedded camera sensor on seamless studio canvas"
              width="380"
              height="380"
              loading="lazy"
              decoding="async"
              className="w-full max-w-[380px] h-auto object-contain select-none mix-blend-multiply"
            />
            {data && (
              <div className="w-full max-w-[420px] mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] text-[#52565F]">
                <span>
                  {result.execution_mode === 'target_manifest_profile' ? 'SPEC' : 'BUILD'}{' '}
                  <strong className="text-[#111214]">{result.compilation_id}</strong>
                  {result.execution_mode === 'target_manifest_profile' && (
                    <span className="ml-1.5 text-[#565A63]">· runner builds weights</span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#135D33] font-semibold">
                  <Layers size={12} /> SHA-256 · SLSA L{data.slsa_level} Spec
                </span>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-6">
            <ErrorBanner error={error} onDismiss={() => setError(null)} />
          </div>
        )}

        {/* Architectural 1px Hairline Target Matrix */}
        <div className="mt-10 rounded-[8px] border border-[rgba(17,18,20,0.09)] overflow-hidden bg-[rgba(17,18,20,0.09)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[1px]">
          {loading && !(data?.targets || []).length
            ? [0, 1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="bg-white p-6 space-y-4">
                  <SkeletonRow height="18px" />
                  <SkeletonRow height="24px" />
                  <SkeletonRow height="52px" />
                </div>
              ))
            : (data?.targets || []).map((t, idx) => {
            const isHighlighted = highlightedTarget && t.target.includes(highlightedTarget);
            return (
            <div
              key={t.target}
              className={`p-6 flex flex-col justify-between transition-colors ${
                isHighlighted
                  ? 'bg-[#FFF9F6] ring-1 ring-inset ring-[#FF5A1F]'
                  : 'bg-white hover:bg-[#FAF9F6]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-wider text-[#52565F]">
                    {idx === 5 ? <Sparkles size={13} className="text-[#FF5A1F]" /> : <Cpu size={13} className="text-[#FF5A1F]" />}
                    {t.silicon}
                  </span>
                  <span className="font-mono-tech text-[11px] font-semibold text-[#135D33]">
                    {t.speedup}
                  </span>
                </div>

                <h3 className="mt-3 font-display font-medium text-[17px] text-[#111214] tracking-[-0.02em]">{t.target}</h3>
              </div>

              <div className="mt-5 pt-4 border-t border-black/8 space-y-1.5 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <span className="text-[#565A63]">Latency</span>
                  <span className="font-semibold text-[#111214]">
                    {t.latency_ms} ms &middot; {t.fps} FPS
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#565A63]">
                    {t.lora_delta_mb ? 'LoRA Delta' : 'Artifact'}
                  </span>
                  <span className="font-semibold text-[#B9380D]">
                    {t.lora_delta_mb ? `${t.lora_delta_mb} MB vs 2.5 GB` : `${t.size_mb} MB`}
                  </span>
                </div>
                <div className="pt-1 text-[11px] text-[#52565F] truncate">{t.binary}</div>
              </div>
            </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
