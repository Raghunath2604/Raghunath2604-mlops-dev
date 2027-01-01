package main

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
)

// FSReader abstracts OS probes for deterministic cross-platform hardware auto-detection tests.
type FSReader interface {
	Exists(path string) bool
	ReadFile(path string) ([]byte, error)
	LookPath(bin string) bool
}

// GlobReader optionally enumerates physical hardware device nodes (cameras, serial bridges, SPI/I2C buses).
type GlobReader interface {
	Glob(pattern string) []string
}

type osFSReader struct{}

func (osFSReader) Exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func (osFSReader) ReadFile(path string) ([]byte, error) {
	return os.ReadFile(path)
}

func (osFSReader) LookPath(bin string) bool {
	_, err := exec.LookPath(bin)
	return err == nil
}

func (osFSReader) Glob(pattern string) []string {
	m, err := filepath.Glob(pattern)
	if err != nil {
		return nil
	}
	return m
}

// SiliconProfile captures the detected accelerator, peripherals, runtime backends, and SLM capabilities.
type SiliconProfile struct {
	HWClass             string   `json:"hw_class"`
	Arch                string   `json:"arch"`
	OS                  string   `json:"os"`
	BoardModel          string   `json:"board_model"`
	PreferredFormat     string   `json:"preferred_format"`
	Accelerators        []string `json:"accelerators"`
	AvailableRuntimes   []string          `json:"available_runtimes"`
	Peripherals         []string          `json:"peripherals,omitempty"`
	DriverVersions      map[string]string `json:"driver_versions,omitempty"`
	HardwareFingerprint string            `json:"hardware_fingerprint,omitempty"`
	SupportsGGUF        bool     `json:"supports_gguf"`
	SupportsMLC         bool     `json:"supports_mlc"`
	SupportsTRTLLM      bool     `json:"supports_trtllm"`
	SupportsLoRASwap    bool     `json:"supports_lora_swap"`
	SupportsVLA         bool     `json:"supports_vla"`
	RuntimeDegraded     bool     `json:"runtime_degraded,omitempty"`
	PrecisionFallback   string   `json:"precision_fallback,omitempty"`
	Warnings            []string `json:"warnings,omitempty"`
}

func computeHWFingerprint(fs FSReader, boardModel string) string {
	seed := boardModel + ":" + runtime.GOOS + ":" + runtime.GOARCH
	for _, idPath := range []string{"/etc/machine-id", "/var/lib/dbus/machine-id", "/sys/class/dmi/id/product_uuid"} {
		if b, err := fs.ReadFile(idPath); err == nil {
			if s := strings.TrimSpace(string(b)); s != "" {
				seed = s + ":" + seed
				break
			}
		}
	}
	if host, err := os.Hostname(); err == nil && host != "" {
		seed += ":" + host
	}
	sum := sha256.Sum256([]byte(seed))
	return hex.EncodeToString(sum[:16])
}

func appendUniqueStr(slice []string, vals ...string) []string {
	seen := make(map[string]bool, len(slice))
	for _, s := range slice {
		seen[s] = true
	}
	for _, v := range vals {
		if v != "" && !seen[v] {
			seen[v] = true
			slice = append(slice, v)
		}
	}
	return slice
}

// ProbeHardware inspects device nodes (/dev/nvhost-ctrl, /dev/hailo0, /dev/rknpu, /dev/apex_0, /dev/dri/renderD128),
// Apple CoreML silicon, and SLM/VLA runtimes (llama.cpp GGUF, MLC-LLM, TensorRT-LLM) to route the optimal model artifact.
func ProbeHardware(fs FSReader) SiliconProfile {
	if fs == nil {
		fs = osFSReader{}
	}
	hasLlama := fs.LookPath("llama-server") || fs.LookPath("llama-cli")
	hasMLC := fs.LookPath("mlc_llm") || fs.LookPath("mlc_chat")
	hasTRTLLM := fs.LookPath("trtllm-build")
	p := SiliconProfile{
		HWClass:         "x86_64",
		Arch:            runtime.GOARCH,
		OS:              runtime.GOOS,
		BoardModel:      "Generic Edge Node",
		PreferredFormat: "onnx",
		SupportsGGUF:    hasLlama,
		SupportsMLC:     hasMLC,
		SupportsTRTLLM:  hasTRTLLM,
	}
	p.SupportsLoRASwap = hasLlama || hasMLC || hasTRTLLM
	p.SupportsVLA = hasLlama || hasMLC || hasTRTLLM

	if runtime.GOARCH == "arm64" && runtime.GOOS != "darwin" {
		p.HWClass = "arm_custom"
	} else if runtime.GOARCH == "riscv64" {
		p.HWClass = "riscv64_cpu"
	}

	// Read device tree model if available (Raspberry Pi, Jetson, Rockchip SBCs).
	if raw, err := fs.ReadFile("/proc/device-tree/model"); err == nil {
		p.BoardModel = strings.TrimRight(string(raw), "\x00\n\r ")
	}
	lowerModel := strings.ToLower(p.BoardModel)

	// Apple Silicon / macOS CoreML Neural Engine detection.
	if runtime.GOOS == "darwin" || fs.Exists("/System/Library/Frameworks/CoreML.framework") || strings.Contains(lowerModel, "apple") {
		p.Accelerators = append(p.Accelerators, "ane", "metal")
		p.HWClass = "apple_silicon"
		p.PreferredFormat = "coreml"
		p.AvailableRuntimes = append(p.AvailableRuntimes, "coreml")
		p.SupportsVLA = true
	}

	// 1. NVIDIA Jetson detection (/dev/nvhost-ctrl / tegra release).
	if fs.Exists("/dev/nvhost-ctrl") || fs.Exists("/etc/nv_tegra_release") {
		p.Accelerators = append(p.Accelerators, "cuda", "tensorrt")
		p.PreferredFormat = "tensorrt"
		if strings.Contains(lowerModel, "orin") {
			p.HWClass = "jetson_orin"
			p.SupportsVLA = true
		} else {
			p.HWClass = "jetson_nano"
		}
		if fs.LookPath("trtexec") || fs.LookPath("tensorrt") {
			p.AvailableRuntimes = append(p.AvailableRuntimes, "tensorrt")
		}
		if p.SupportsTRTLLM {
			p.AvailableRuntimes = append(p.AvailableRuntimes, "tensorrt-llm")
		}
		if fs.LookPath("llama-server") || fs.LookPath("llama-cli") {
			p.SupportsGGUF = true
			p.SupportsLoRASwap = true
			p.AvailableRuntimes = append(p.AvailableRuntimes, "llama.cpp-cuda")
		}
	}

	// 2. Hailo-8 / Hailo-8L PCIe NPU detection (/dev/hailo0 across ARM64/RPi5 and x86_64 gateways).
	if fs.Exists("/dev/hailo0") || fs.Exists("/sys/class/hailo_chardev") {
		p.Accelerators = append(p.Accelerators, "hailo8")
		if p.HWClass == "arm_custom" || strings.Contains(lowerModel, "raspberry pi 5") {
			p.HWClass = "rpi5"
			p.PreferredFormat = "hef"
		} else if p.HWClass == "x86_64" && p.PreferredFormat == "onnx" {
			p.HWClass = "hailo8"
			p.PreferredFormat = "hef"
		} else if p.PreferredFormat == "onnx" {
			p.PreferredFormat = "hef"
		}
		p.AvailableRuntimes = append(p.AvailableRuntimes, "hailort")
	}

	// 3. Rockchip RK3588 NPU detection (/dev/rknpu).
	if fs.Exists("/dev/rknpu") {
		p.Accelerators = append(p.Accelerators, "rknpu")
		p.HWClass = "rk3588"
		p.PreferredFormat = "rknn"
		p.AvailableRuntimes = append(p.AvailableRuntimes, "rknn-lite2")
	}

	// 4. Google Coral Edge TPU detection (/dev/apex_0).
	if fs.Exists("/dev/apex_0") {
		p.Accelerators = append(p.Accelerators, "edgetpu")
		if p.PreferredFormat == "onnx" {
			p.HWClass = "coral"
			p.PreferredFormat = "tflite"
		}
		p.AvailableRuntimes = append(p.AvailableRuntimes, "libedgetpu")
	}

	// 5. Raspberry Pi fallback detection without PCIe accelerator.
	if strings.Contains(lowerModel, "raspberry pi 5") && p.HWClass == "arm_custom" {
		p.HWClass = "rpi5"
		p.PreferredFormat = "onnx"
	} else if strings.Contains(lowerModel, "raspberry pi 4") && p.HWClass == "arm_custom" {
		p.HWClass = "rpi4"
		p.PreferredFormat = "tflite"
	}

	// 6. Workstation / Industrial x86_64 NVIDIA CUDA GPU detection (non-Tegra PCIe GPUs).
	if p.HWClass != "jetson_orin" && p.HWClass != "jetson_nano" && (fs.Exists("/dev/nvidia0") || fs.LookPath("nvidia-smi")) {
		p.Accelerators = appendUniqueStr(p.Accelerators, "cuda")
		if fs.LookPath("trtexec") || fs.LookPath("tensorrt") {
			p.Accelerators = appendUniqueStr(p.Accelerators, "tensorrt")
			p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "tensorrt")
		}
		if p.PreferredFormat == "onnx" && (p.HWClass == "x86_64" || p.HWClass == "arm_custom") {
			p.HWClass = "cuda_gpu"
		}
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "onnxruntime-gpu")
		if p.SupportsGGUF {
			p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "llama.cpp-cuda")
		}
	}

	// 7. Intel Core Ultra / Arrow Lake integrated VPU/NPU (/dev/accel/accel0).
	if fs.Exists("/dev/accel/accel0") || fs.Exists("/sys/class/accel/accel0") {
		p.Accelerators = appendUniqueStr(p.Accelerators, "intel_npu", "openvino")
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "openvino")
		if (p.HWClass == "x86_64" || p.HWClass == "arm_custom") && p.PreferredFormat == "onnx" {
			p.PreferredFormat = "openvino"
		}
	}

	// 8. AMD ROCm / Ryzen AI GPU & NPU (/dev/kfd).
	if fs.Exists("/dev/kfd") || fs.LookPath("rocminfo") || fs.LookPath("amd-smi") {
		p.Accelerators = appendUniqueStr(p.Accelerators, "rocm")
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "rocm")
		if (p.HWClass == "x86_64" || p.HWClass == "arm_custom") && p.PreferredFormat == "onnx" {
			p.HWClass = "amd_rocm"
		}
	}

	// 9. Qualcomm QNN / Hexagon NPU (/dev/adsprpc-smd).
	if fs.Exists("/dev/adsprpc-smd") || fs.LookPath("qnn-net-run") {
		p.Accelerators = appendUniqueStr(p.Accelerators, "qnn")
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "qnn")
		if p.HWClass == "x86_64" || p.HWClass == "arm_custom" {
			p.HWClass = "qualcomm_qnn"
		}
	}

	// 10. x86_64 Intel OpenVINO / AVX2 / iGPU detection (never overwrite already-selected discrete NPU/GPU formats).
	if p.HWClass == "x86_64" || (runtime.GOARCH == "amd64" && runtime.GOOS == "linux") {
		if raw, err := fs.ReadFile("/proc/cpuinfo"); err == nil {
			cpuLower := strings.ToLower(string(raw))
			if strings.Contains(cpuLower, "avx_vnni") || strings.Contains(cpuLower, "avx2") {
				p.Accelerators = appendUniqueStr(p.Accelerators, "avx2")
			}
		}
		if fs.Exists("/dev/dri/renderD128") || fs.LookPath("ovc") || fs.LookPath("benchmark_app") {
			p.Accelerators = appendUniqueStr(p.Accelerators, "igpu_vaapi", "openvino")
			if p.PreferredFormat == "onnx" {
				p.PreferredFormat = "openvino"
			}
			p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "openvino")
		}
	}

	if fs.LookPath("onnxruntime") || len(p.AvailableRuntimes) == 0 {
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "onnxruntime")
	}
	// Explicit driver/accelerator degradation warnings for graceful FP16->INT8/CPU fallback.
	if (fs.Exists("/dev/nvhost-ctrl") || fs.Exists("/etc/nv_tegra_release")) && !fs.LookPath("trtexec") && !fs.LookPath("tensorrt") {
		p.RuntimeDegraded = true
		p.PrecisionFallback = "fp16->onnx_cpu"
		p.Warnings = append(p.Warnings, "Jetson CUDA device detected but trtexec/TensorRT runtime missing; degrading to ONNX/CPU fallback.")
	}
	if (fs.Exists("/dev/hailo0") || fs.Exists("/sys/class/hailo_chardev")) && !fs.LookPath("hailortcli") {
		p.RuntimeDegraded = true
		p.PrecisionFallback = "hef->onnx_cpu"
		p.Warnings = append(p.Warnings, "Hailo NPU device node detected but hailortcli missing; verify HailoRT driver installation.")
	}
	if len(p.Accelerators) == 0 {
		p.RuntimeDegraded = true
		p.PrecisionFallback = "fp16->int8_cpu"
		p.Warnings = append(p.Warnings, "No hardware NPU/GPU accelerator detected; running in CPU fallback mode (INT8 recommended).")
	}
	if p.SupportsGGUF {
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "llama.cpp")
	}
	if p.SupportsMLC {
		p.AvailableRuntimes = appendUniqueStr(p.AvailableRuntimes, "mlc-llm")
	}
	if gr, ok := fs.(GlobReader); ok {
		var periphs []string
		for _, pat := range []string{"/dev/video*", "/dev/ttyUSB*", "/dev/ttyACM*", "/dev/spidev*", "/dev/i2c-*", "/sys/class/net/can*"} {
			periphs = append(periphs, gr.Glob(pat)...)
		}
		sort.Strings(periphs)
		if len(periphs) > 16 {
			periphs = periphs[:16]
		}
		p.Peripherals = periphs
	}
	// Capture exact OS/BSP/driver ABI versions to prevent JetPack/CUDA/Hailo/RKNN mismatches.
	drvVers := map[string]string{}
	readFirstLine := func(path string) string {
		b, err := fs.ReadFile(path)
		if err != nil {
			return ""
		}
		line := strings.TrimSpace(strings.SplitN(string(b), "\n", 2)[0])
		if len(line) > 120 {
			line = line[:120]
		}
		return line
	}
	for k, path := range map[string]string{
		"l4t":    "/etc/nv_tegra_release",
		"kernel": "/proc/sys/kernel/osrelease",
		"hailo":  "/sys/module/hailo_pci/version",
		"rknpu":  "/sys/kernel/debug/rknpu/version",
	} {
		if v := readFirstLine(path); v != "" {
			drvVers[k] = v
		}
	}
	if b, err := fs.ReadFile("/usr/local/cuda/version.json"); err == nil {
		rawStr := string(b)
		if idx := strings.Index(rawStr, `"version"`); idx >= 0 {
			seg := rawStr[idx:]
			if col := strings.Index(seg, ":"); col >= 0 {
				val := strings.Trim(seg[col+1:], " \t\r\n\",{}")
				if sp := strings.IndexAny(val, ",\n\r\""); sp >= 0 {
					val = val[:sp]
				}
				if val != "" {
					drvVers["cuda"] = strings.TrimSpace(val)
				}
			}
		}
	}
	if len(drvVers) > 0 {
		p.DriverVersions = drvVers
	}
	p.HardwareFingerprint = computeHWFingerprint(fs, p.BoardModel)
	return p
}
