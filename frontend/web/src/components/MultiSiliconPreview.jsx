import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, Layers, Play, Sparkles } from 'lucide-react';
import { compileModel } from '../lib/api';

const PRESET_MODELS = [
  {
    id: 'vision',
    label: 'yolov8s-defect.onnx',
    model_name: 'yolov8s-defect',
    filename: 'yolov8s-defect.onnx',
    precision: 'fp16',
    file_size: 44_000_000,
    tagNote: 'Industrial PCB Vision · 44 MB ONNX',
  },
  {
    id: 'qwen',
    label: 'qwen2.5-1.5b-instruct.gguf',
    model_name: 'qwen2.5-1.5b-instruct',
    filename: 'qwen2.5-1.5b-instruct.gguf',
    precision: 'q4_k_m',
    file_size: 980_000_000,
    tagNote: 'Edge SLM + 14.2 MB bsdiff4 LoRA Delta',
  },
  {
    id: 'phi',
    label: 'phi-3.5-vision-lora.safetensors',
    model_name: 'phi-3.5-vision-lora',
    filename: 'phi-3.5-vision-lora.safetensors',
    precision: 'int8',
    file_size: 1_900_000_000,
    tagNote: 'VLA / Multimodal SLM · 15 MB LoRA Swap',
  },
];

export function MultiSiliconPreview({ standalone = false }) {
  const [selectedPreset, setSelectedPreset] = useState(PRESET_MODELS[0]);
  const [precision, setPrecision] = useState('fp16');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleCompile = async (preset = selectedPreset, prec = precision) => {
    setLoading(true);
    setError('');
    try {
      const resp = await compileModel({
        model_name: preset.model_name,
        filename: preset.filename,
        precision: prec,
        file_size: preset.file_size,
      });
      setResult(resp);
    } catch (err) {
      setError(err.message || 'Compiler invocation failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleCompile(PRESET_MODELS[0], 'fp16');
  }, []);

  const data = result?.data;

  return (
    <section id="compiler" className={`${standalone ? 'pt-28' : 'py-10'} px-4 md:px-8`}>
      <div className="max-w-[1260px] mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55 }}
          className="atelier-frame p-6 sm:p-8 md:p-12"
        >
          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[rgba(17,18,20,0.08)]">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="font-mono-tech text-xs font-semibold text-[#FF5A1F]">
                  [ 02 / 06 ]
                </span>
                <span className="font-mono-tech text-[11px] uppercase tracking-widest text-[#828690]">
                  Compile Once, Deploy Anywhere · POST /v1/compiler/compile
                </span>
              </div>
              <h2 className="font-display font-bold text-[clamp(1.85rem,3.4vw,2.75rem)] leading-[1.08] text-[#111214]">
                Six silicons &amp; quantized{' '}
                <span className="font-serif-accent text-[clamp(2rem,3.6vw,3rem)]">SLMs</span>{' '}
                from one artifact.
              </h2>
              <p className="mt-2.5 text-[15px] text-[#4D515A] max-w-[640px]">
                Hardware supply chains change overnight. Export once to ONNX or GGUF and dispatch
                SLSA Level 3 attested binaries across NVIDIA TensorRT, Hailo HEF, RKNN, OpenVINO IR,
                Apple CoreML, plus 14.2 MB <code className="font-mono-tech text-xs bg-[#EAE8E1] px-1.5 py-0.5 rounded">bsdiff4</code> LoRA patches.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E3EAFC] text-[#223B7C] font-mono-tech text-xs font-semibold">
                <Layers size={13} /> Qwen 2.5 · Phi-3.5 LoRA
              </span>
              {data?.attestation && (
                <span className="px-3 py-1.5 rounded-full bg-[#DFF3E4] text-[#135D33] font-mono-tech text-xs font-semibold">
                  SLSA L{data.slsa_level} Verified
                </span>
              )}
            </div>
          </div>

          {/* Interactive Workbench Controls */}
          <div className="mt-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F4F0] border border-[rgba(17,18,20,0.08)]">
            <div className="flex flex-wrap gap-2">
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
                    className={`px-3.5 py-2 rounded-xl font-mono-tech text-xs transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#111214] text-white border-[#111214]'
                        : 'bg-white text-[#4D515A] border-[rgba(17,18,20,0.09)] hover:border-[rgba(17,18,20,0.25)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex bg-white border border-[rgba(17,18,20,0.09)] rounded-xl p-1 font-mono-tech text-xs">
                {['fp16', 'int8', 'q4_k_m'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPrecision(p);
                      handleCompile(selectedPreset, p);
                    }}
                    className={`px-2.5 py-1 rounded-lg uppercase cursor-pointer transition-colors ${
                      precision === p ? 'bg-[#EAE8E1] text-[#111214] font-bold' : 'text-[#828690]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleCompile()}
                disabled={loading}
                className="cta-primary !py-2 !px-4 !text-xs disabled:opacity-60"
              >
                <Play size={12} />
                {loading ? 'Compiling...' : 'Compile Live'}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-mono-tech">
              {error}
            </div>
          )}

          {/* Live Provenance Bar */}
          {data && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#FAF9F6] border border-[rgba(17,18,20,0.07)] font-mono-tech text-[11px] text-[#4D515A]">
              <span>
                BUILD <strong className="text-[#111214]">{result.compilation_id}</strong>
              </span>
              <span className="truncate max-w-[340px]">
                SHA256 <strong className="text-[#111214]">{data.sha256}</strong>
              </span>
              <span>
                ATTESTATION <strong className="text-[#135D33]">{data.attestation}</strong>
              </span>
            </div>
          )}

          {/* 2x3 Crisp Target Cards */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data?.targets || []).map((t, idx) => (
              <motion.div
                key={t.target}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.35 }}
                className="atelier-subcard p-5 flex flex-col justify-between hover:border-[rgba(17,18,20,0.22)] transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#FF5A1F]/10 text-[#FF5A1F] grid place-items-center shrink-0">
                      {idx === 5 ? <Sparkles size={15} /> : <Cpu size={15} />}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-[rgba(17,18,20,0.08)] font-mono-tech text-[10px] font-semibold text-[#135D33]">
                      {t.status} &middot; {t.speedup}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display font-bold text-[15px] text-[#111214]">
                    {t.target}
                  </h3>
                  <div className="text-xs text-[#4D515A] mt-0.5">{t.silicon}</div>
                </div>

                <div className="mt-4 pt-3 border-t border-[rgba(17,18,20,0.07)] space-y-2">
                  <div className="flex items-center justify-between font-mono-tech text-xs">
                    <span className="text-[#828690]">Latency / FPS</span>
                    <span className="font-semibold text-[#111214]">
                      {t.latency_ms} ms &middot; {t.fps} FPS
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-tech text-xs">
                    <span className="text-[#828690]">
                      {t.lora_delta_mb ? 'bsdiff4 LoRA Delta' : 'Artifact Size'}
                    </span>
                    <span className="font-semibold text-[#FF5A1F]">
                      {t.lora_delta_mb ? `${t.lora_delta_mb} MB vs 2.5 GB` : `${t.size_mb} MB`}
                    </span>
                  </div>
                  <div className="font-mono-tech text-[11px] bg-white rounded-lg px-2.5 py-1.5 border border-[rgba(17,18,20,0.07)] text-[#52565F] truncate">
                    {t.binary}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
