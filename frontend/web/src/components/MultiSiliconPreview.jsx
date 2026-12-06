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
    <section id="compiler" className={`band-white ${standalone ? 'pt-28 pb-20' : 'py-20 md:py-28'}`}>
      <div className="max-w-[1340px] mx-auto px-5 md:px-10">
        {/* Top Clean Open Split Header (No Outer Border Frame) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5 }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center pb-12 border-b border-[rgba(17,18,20,0.08)]"
        >
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center gap-3 font-mono-tech text-[11px] tracking-[0.08em] text-[#7C808B]">
              <span className="text-[#FF5A1F] font-semibold">[ 2 / 6 ]</span>
              <span>COMPILE ONCE, DEPLOY ANYWHERE &middot; POST /v1/compiler/compile</span>
            </div>

            <h2 className="font-display font-bold text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.06] text-[#111214]">
              One source artifact.{' '}
              <span className="font-serif-accent text-[clamp(2.2rem,3.9vw,3.35rem)]">
                Six production silicons.
              </span>
            </h2>

            <p className="text-[15.5px] text-[#4D515A] max-w-[600px] leading-relaxed">
              Supply chains shift from NVIDIA Jetson to Hailo-8 or Rockchip overnight. Dispatch
              SLSA Level 3 verified TensorRT, HEF, RKNN, OpenVINO IR, Apple CoreML, and 14.2 MB{' '}
              <code className="font-mono-tech text-xs bg-[#F4F3EE] px-1.5 py-0.5 rounded">bsdiff4</code>{' '}
              LoRA updates from one command.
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
                    className={`px-3.5 py-2 rounded-[10px] font-mono-tech text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111214] text-white'
                        : 'bg-[#F4F3EE] text-[#4D515A] hover:bg-[#E7E5DE] hover:text-[#111214]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <div className="inline-flex bg-[#F4F3EE] rounded-[10px] p-1 font-mono-tech text-xs">
                {['fp16', 'int8', 'q4_k_m'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPrecision(p);
                      handleCompile(selectedPreset, p);
                    }}
                    className={`px-2.5 py-1 rounded-md uppercase cursor-pointer transition-colors ${
                      precision === p ? 'bg-white text-[#111214] font-bold shadow-xs' : 'text-[#7C808B]'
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

          {/* Right Curated Isometric Silicon Studio Render */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-end">
            <img
              src="/silicon-cluster.jpg"
              alt="Isometric neural processor modules and embedded camera sensor on seamless white background"
              loading="lazy"
              decoding="async"
              className="w-full max-w-[360px] h-auto object-contain select-none"
            />
            {data && (
              <div className="w-full max-w-[420px] mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] text-[#52565F]">
                <span>
                  BUILD <strong className="text-[#111214]">{result.compilation_id}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#135D33] font-semibold">
                  <Layers size={12} /> SLSA L{data.slsa_level} Verified
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {error && (
          <div className="mt-6 p-3.5 rounded-xl bg-red-50 text-red-700 text-xs font-mono-tech">
            {error}
          </div>
        )}

        {/* Pixelcore-Inspired Open Tile Grid (Flat Stone Cards, Subtle Typography, >> Corner) */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {(data?.targets || []).map((t, idx) => (
            <motion.div
              key={t.target}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.04, duration: 0.35 }}
              className="rounded-2xl bg-[#F4F3EE] hover:bg-[#ECEAE3] p-6 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl bg-white text-[#FF5A1F] grid place-items-center shrink-0">
                    {idx === 5 ? <Sparkles size={16} /> : <Cpu size={16} />}
                  </span>
                  <span className="font-mono-tech text-[11px] font-semibold text-[#135D33] bg-[#DFF3E4] px-2.5 py-0.5 rounded-full">
                    {t.speedup}
                  </span>
                </div>

                <h3 className="mt-5 font-display font-bold text-base text-[#111214]">{t.target}</h3>
                <div className="text-xs text-[#52565F] mt-0.5">{t.silicon}</div>
              </div>

              <div className="mt-5 pt-4 border-t border-black/8 space-y-2 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <span className="text-[#7C808B]">Speed</span>
                  <span className="font-semibold text-[#111214]">
                    {t.latency_ms} ms &middot; {t.fps} FPS
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#7C808B]">
                    {t.lora_delta_mb ? 'bsdiff4 LoRA' : 'Binary'}
                  </span>
                  <span className="font-semibold text-[#FF5A1F]">
                    {t.lora_delta_mb ? `${t.lora_delta_mb} MB vs 2.5 GB` : `${t.size_mb} MB`}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 text-[11px] text-[#4D515A]">
                  <span className="truncate max-w-[230px]">{t.binary}</span>
                  <span className="text-[#7C808B]">&gt;&gt;</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
