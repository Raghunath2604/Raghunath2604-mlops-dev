import React, { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { compileModel } from '../lib/api';
import { ErrorBanner, LoadingSpinner, translateApiError, useToast } from './uiFeedback';

const PRESET_MODELS = [
  { id: 'vision', label: 'yolov8s-defect.onnx', model_name: 'yolov8s-defect', filename: 'yolov8s-defect.onnx', precision: 'fp16', file_size: 44_000_000 },
  { id: 'qwen', label: 'qwen2.5-1.5b-instruct.gguf', model_name: 'qwen2.5-1.5b-instruct', filename: 'qwen2.5-1.5b-instruct.gguf', precision: 'q4_k_m', file_size: 980_000_000 },
  { id: 'phi', label: 'phi-3.5-vision-lora.safetensors', model_name: 'phi-3.5-vision-lora', filename: 'phi-3.5-vision-lora.safetensors', precision: 'int8', file_size: 1_900_000_000 },
];

const DEFAULT_COMPILE_RESULT = {
  execution_mode: 'target_manifest_profile',
  compilation_id: 'cmp_profile_fp16',
  data: {
    slsa_level: 3,
    targets: [
      { silicon: 'TensorRT 10.0', target: 'NVIDIA Jetson Orin / Xavier', speedup: '4.2x', latency_ms: 2.8, fps: 357, size_mb: 27.3, binary: 'yolov8s-defect_fp16_orin.engine' },
      { silicon: 'HailoRT Dataflow v3.28', target: 'Raspberry Pi 5 + Hailo-8 / 8L', speedup: '6.8x', latency_ms: 6.1, fps: 163, size_mb: 14.7, binary: 'yolov8s-defect_quant_hailo8.hef' },
      { silicon: 'RKNN-Toolkit2 v2.0', target: 'Rockchip RK3588 NPU', speedup: '4.6x', latency_ms: 8.2, fps: 121, size_mb: 11.7, binary: 'yolov8s-defect_fp16_rk3588.rknn' },
      { silicon: 'OpenVINO IR 2024.4', target: 'Intel Core / Xeon / Arc', speedup: '3.7x', latency_ms: 5.4, fps: 185, size_mb: 23.1, binary: 'yolov8s-defect_fp16_openvino.xml' },
      { silicon: 'CoreML 8 (.mlpackage)', target: 'Apple Silicon (Neural Engine)', speedup: '4.1x', latency_ms: 3.4, fps: 294, size_mb: 21.8, binary: 'yolov8s-defect_fp16.mlpackage' },
      { silicon: 'llama.cpp · MLC · TensorRT-LLM', target: 'SLM & VLA (GGUF / LoRA delta)', speedup: '3.4x', latency_ms: 18.5, fps: 54, lora_delta_mb: 14.2, binary: 'yolov8s-defect_q4_k_m_lora.gguf' },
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
      if (seq === compileSeqRef.current) setLoading(false);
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
    <section
      ref={sectionRef}
      id="compiler"
      className={`bg-white ${standalone ? 'pt-28 pb-20' : 'py-16 md:py-24'} border-b border-[#E2E8F0]`}
    >
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7 space-y-3">
            {standalone ? (
              <h1 className="hero-h font-semibold text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] tracking-[-0.03em] text-[#0F172A]">
                Compile once for six targets
              </h1>
            ) : (
              <h2 className="font-semibold text-[clamp(1.6rem,2.5vw,2.05rem)] leading-[1.15] tracking-[-0.025em] text-[#0F172A]">
                Compile once for six targets
              </h2>
            )}
            <p className="text-[15.5px] text-[#475569] max-w-[600px] leading-[1.6]">
              Upload one ONNX, GGUF, or SafeTensors artifact. Get target build profiles and SLSA Level 3
              metadata for TensorRT, Hailo HEF, RKNN, OpenVINO, CoreML, and quantized LoRA deltas.
            </p>
          </div>

          <div className="lg:col-span-5 rounded-[8px] border border-[#1E293B] bg-[#0F172A] px-4 py-3 font-mono-tech text-[11.5px] text-slate-200 overflow-x-auto">
            <div className="text-slate-400 text-[10.5px] mb-1">Example CLI invocation</div>
            <div className="whitespace-nowrap">
              <span className="text-[#60A5FA]">$ </span>
              mlops compile {selectedPreset.filename} --precision {precision} --all
            </div>
            <div className="text-emerald-400 text-[11px] mt-1">
              build {result?.compilation_id || 'cmp_profile'} · slsa-l{data?.slsa_level ?? 3} · sha256 verified
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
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
                className={`seg-inline px-3 h-9 rounded-[6px] font-mono-tech text-[12px] border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-[#F8F9FA] border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <div className="inline-flex bg-[#F8F9FA] border border-[#E2E8F0] rounded-[6px] p-0.5 font-mono-tech text-[11.5px]">
            {['fp16', 'int8', 'q4_k_m'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPrecision(p);
                  handleCompile(selectedPreset, p);
                }}
                className={`seg-inline px-2.5 h-8 rounded-[4px] uppercase cursor-pointer transition-colors ${
                  precision === p ? 'bg-white text-[#0F172A] font-semibold border border-[#E2E8F0]' : 'text-[#64748B]'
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
            className="cta-primary !h-9 !px-3.5 !text-[13px] disabled:opacity-60"
          >
            {loading ? <LoadingSpinner /> : <Play size={12} />}
            {loading ? 'Running...' : 'Run compile API'}
          </button>
        </div>

        {error && <ErrorBanner error={error} onDismiss={() => setError(null)} />}

        {/* Real engineering spec table instead of 6 identical cards */}
        <div className="overflow-x-auto rounded-[8px] border border-[#E2E8F0] bg-white">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[12px] font-medium text-[#475569]">
                <th className="py-3 px-3">Target hardware</th>
                <th className="py-3 px-3">Engine</th>
                <th className="py-3 px-3">Latency</th>
                <th className="py-3 px-3">Speedup</th>
                <th className="py-3 px-3">Size</th>
                <th className="py-3 px-3">Artifact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[12.5px]">
              {(data?.targets || []).map((t) => {
                const isHighlighted = highlightedTarget && t.target.includes(highlightedTarget);
                const shortTarget = String(t.target || '').replace('SLM & VLA Models (GGUF / MLC / TensorRT-LLM + LoRA)', 'Edge SLM / VLA (GGUF + LoRA)');
                const shortEngine = String(t.silicon || '').replace('LLAMA.CPP · MLC · TENSORRT-LLM · BSDIFF4 LORA', 'llama.cpp · MLC · LoRA').replace('HAILO HEF (DATAFLOW V3.28)', 'Hailo HEF v3.28').replace('COREML 8 (.MLPACKAGE)', 'CoreML 8').replace('OPENVINO IR 2024.4', 'OpenVINO 2024.4').replace('RKNN-TOOLKIT2 V2.0', 'RKNN v2.0').replace('TENSORRT 10.0', 'TensorRT 10.0');
                return (
                  <tr
                    key={t.target}
                    className={isHighlighted ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8F9FA]'}
                  >
                    <td className="py-3 px-3 font-medium text-[#0F172A] whitespace-nowrap">{shortTarget}</td>
                    <td className="py-3 px-3 text-[#475569] whitespace-nowrap">{shortEngine}</td>
                    <td className="py-3 px-3 font-mono-tech text-[11.5px] text-[#0F172A] whitespace-nowrap">
                      {t.latency_ms}ms · {t.fps} FPS
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-[11.5px] font-medium text-[#047857] whitespace-nowrap">
                      {t.speedup}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-[11.5px] text-[#1D4ED8] whitespace-nowrap">
                      {t.lora_delta_mb ? `${t.lora_delta_mb} MB Δ` : `${t.size_mb} MB`}
                    </td>
                    <td className="py-3 px-3 font-mono-tech text-[11px] text-[#64748B] whitespace-nowrap">
                      {t.binary}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {result?.execution_mode === 'target_manifest_profile' && (
          <p className="text-[12px] text-[#64748B]">
            Sandbox endpoint returns reference target manifest profiles; vendor SDK runners compile production weights inside isolated containers.
          </p>
        )}
      </div>
    </section>
  );
}
