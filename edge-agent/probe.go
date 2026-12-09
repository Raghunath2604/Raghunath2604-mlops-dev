package main

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
)

// FSReader abstracts OS probes for deterministic cross-platform hardware auto-detection tests.
type FSReader interface {
	Exists(path string) bool
	ReadFile(path string) ([]byte, error)
	LookPath(bin string) bool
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

// SiliconProfile captures the detected accelerator, runtime backends, and SLM capabilities.
type SiliconProfile struct {
	HWClass           string   `json:"hw_class"`
	Arch              string   `json:"arch"`
	OS                string   `json:"os"`
	BoardModel        string   `json:"board_model"`
	PreferredFormat   string   `json:"preferred_format"`
	Accelerators      []string `json:"accelerators"`
	AvailableRuntimes []string `json:"available_runtimes"`
	SupportsGGUF      bool     `json:"supports_gguf"`
	SupportsMLC       bool     `json:"supports_mlc"`
	SupportsTRTLLM    bool     `json:"supports_trtllm"`
	SupportsLoRASwap  bool     `json:"supports_lora_swap"`
	SupportsVLA       bool     `json:"supports_vla"`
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

	// 6. x86_64 Intel OpenVINO / AVX2 / iGPU detection (never overwrite already-selected discrete NPU/GPU formats).
	if p.HWClass == "x86_64" || (runtime.GOARCH == "amd64" && runtime.GOOS == "linux") {
		if raw, err := fs.ReadFile("/proc/cpuinfo"); err == nil {
			cpuLower := strings.ToLower(string(raw))
			if strings.Contains(cpuLower, "avx_vnni") || strings.Contains(cpuLower, "avx2") {
				p.Accelerators = append(p.Accelerators, "avx2")
			}
		}
		if fs.Exists("/dev/dri/renderD128") || fs.LookPath("ovc") || fs.LookPath("benchmark_app") {
			p.Accelerators = append(p.Accelerators, "igpu_vaapi", "openvino")
			if p.PreferredFormat == "onnx" {
				p.PreferredFormat = "openvino"
			}
			p.AvailableRuntimes = append(p.AvailableRuntimes, "openvino")
		}
	}

	if fs.LookPath("onnxruntime") || len(p.AvailableRuntimes) == 0 {
		p.AvailableRuntimes = append(p.AvailableRuntimes, "onnxruntime")
	}
	if p.SupportsGGUF {
		p.AvailableRuntimes = append(p.AvailableRuntimes, "llama.cpp")
	}
	if p.SupportsMLC {
		p.AvailableRuntimes = append(p.AvailableRuntimes, "mlc-llm")
	}
	return p
}
