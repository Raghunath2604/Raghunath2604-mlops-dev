package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
)

var (
	cpuStatMu    sync.Mutex
	prevCPUTotal uint64
	prevCPUIdle  uint64
	hasPrevCPU   bool
)

// CgroupConfig defines hardware-level memory, CPU, and thermal guardrails to protect
// unified-memory edge boards (Jetson, RK3588, RPi) against kernel OOM freezes.
type CgroupConfig struct {
	SlicePath        string
	ProcPath         string
	ThermalGlob      string
	MemoryMaxMB      int
	MemoryDegradePct int
	MemoryHighPct    int
	CPUQuotaPct      int
	ThermalWarnC     float64
	ThermalCritC     float64
}

// DefaultCgroupConfig returns production-safe defaults tuned for industrial edge gateways.
func DefaultCgroupConfig() CgroupConfig {
	return CgroupConfig{
		SlicePath:        getEnvOr("MLOPS_CGROUP_SLICE", "/sys/fs/cgroup/mlops-inference.slice"),
		ProcPath:         "/proc",
		ThermalGlob:      "/sys/class/thermal/thermal_zone*/temp",
		MemoryMaxMB:      getEnvInt("MLOPS_MEM_MAX_MB", 3072),
		MemoryDegradePct: getEnvInt("MLOPS_MEM_DEGRADE_PCT", 80),
		MemoryHighPct:    getEnvInt("MLOPS_MEM_HIGH_PCT", 90),
		CPUQuotaPct:      getEnvInt("MLOPS_CPU_QUOTA_PCT", 85),
		ThermalWarnC:     78.0,
		ThermalCritC:     85.0,
	}
}

// HardwareHealthSnapshot captures real host memory pressure, CPU load, and peak SoC thermal readings.
type HardwareHealthSnapshot struct {
	MemTotalMB           int     `json:"mem_total_mb"`
	MemUsedMB            int     `json:"mem_used_mb"`
	MemUsedPct           float64 `json:"mem_used_pct"`
	CPUUsedPct           float64 `json:"cpu_used_pct"`
	GPUUsedPct           float64 `json:"gpu_used_pct"`
	CgroupCurrentMB      int     `json:"cgroup_current_mb"`
	TempPeakC            float64 `json:"temp_peak_c"`
	ThermalWarning       bool    `json:"thermal_warning"`
	ThermalCritical      bool    `json:"thermal_critical"`
	OOMRisk              bool    `json:"oom_risk"`
	DegradeBatchSize     bool    `json:"degrade_batch_size"`
	RecommendedBatchSize int     `json:"recommended_batch_size"`
	CgroupActive         bool    `json:"cgroup_active"`
	Reason               string  `json:"reason,omitempty"`
}

// EnsureCgroupV2 creates the inference slice (when running as root under cgroups v2),
// enables parent subtree controllers (+memory +cpu), and programs memory.max, memory.high, and cpu.max.
func EnsureCgroupV2(cfg CgroupConfig) error {
	if cfg.SlicePath == "" {
		return nil
	}
	parentSubtree := filepath.Join(filepath.Dir(cfg.SlicePath), "cgroup.subtree_control")
	_ = os.WriteFile(parentSubtree, []byte("+memory +cpu"), 0o644)
	if err := os.MkdirAll(cfg.SlicePath, 0o755); err != nil {
		return fmt.Errorf("cgroup mkdir %s: %w", cfg.SlicePath, err)
	}
	if cfg.MemoryMaxMB > 0 {
		maxBytes := int64(cfg.MemoryMaxMB) * 1024 * 1024
		highBytes := maxBytes * int64(cfg.MemoryHighPct) / 100
		if err := os.WriteFile(filepath.Join(cfg.SlicePath, "memory.max"), []byte(strconv.FormatInt(maxBytes, 10)), 0o644); err != nil {
			return fmt.Errorf("write memory.max: %w", err)
		}
		_ = os.WriteFile(filepath.Join(cfg.SlicePath, "memory.high"), []byte(strconv.FormatInt(highBytes, 10)), 0o644)
	}
	if cfg.CPUQuotaPct > 0 {
		periodUS := 100000
		quotaUS := periodUS * cfg.CPUQuotaPct / 100
		if err := os.WriteFile(filepath.Join(cfg.SlicePath, "cpu.max"), []byte(fmt.Sprintf("%d %d", quotaUS, periodUS)), 0o644); err != nil {
			return fmt.Errorf("write cpu.max: %w", err)
		}
	}
	return nil
}

// AttachPIDToCgroup moves the given inference runner PID into the guarded cgroups v2 slice.
func AttachPIDToCgroup(cfg CgroupConfig, pid int) error {
	if cfg.SlicePath == "" || pid <= 0 {
		return nil
	}
	procs := filepath.Join(cfg.SlicePath, "cgroup.procs")
	return os.WriteFile(procs, []byte(strconv.Itoa(pid)), 0o644)
}

// SampleHardwareHealth inspects Linux /proc/meminfo, /proc/stat, cgroup memory.current, and thermal zones.
// Returns TempPeakC == -1.0 when no thermal sensor sysfs zones are readable (never fabricates 45C).
func SampleHardwareHealth(cfg CgroupConfig) HardwareHealthSnapshot {
	if cfg.MemoryDegradePct <= 0 {
		cfg.MemoryDegradePct = 80
	}
	snap := HardwareHealthSnapshot{
		TempPeakC:            -1.0,
		GPUUsedPct:           -1.0,
		RecommendedBatchSize: 4,
	}

	// Read real CPU busy delta from /proc/stat when running on Linux.
	if rawStat, err := os.ReadFile(filepath.Join(cfg.ProcPath, "stat")); err == nil {
		for _, line := range strings.Split(string(rawStat), "\n") {
			if strings.HasPrefix(line, "cpu ") {
				fields := strings.Fields(line)
				if len(fields) >= 5 {
					var total, idle uint64
					for i := 1; i < len(fields); i++ {
						v, perr := strconv.ParseUint(fields[i], 10, 64)
						if perr != nil {
							continue
						}
						total += v
						if i == 4 || i == 5 {
							idle += v
						}
					}
					cpuStatMu.Lock()
					if hasPrevCPU && total > prevCPUTotal {
						dTotal := total - prevCPUTotal
						dIdle := uint64(0)
						if idle >= prevCPUIdle {
							dIdle = idle - prevCPUIdle
						}
						if dIdle > dTotal {
							dIdle = dTotal
						}
						snap.CPUUsedPct = float64(dTotal-dIdle) * 100.0 / float64(dTotal)
					}
					prevCPUTotal = total
					prevCPUIdle = idle
					hasPrevCPU = true
					cpuStatMu.Unlock()
				}
				break
			}
		}
	}

	// Read host MemTotal and MemAvailable for unified memory safety (Jetson/ARM SoCs).
	memInfoPath := filepath.Join(cfg.ProcPath, "meminfo")
	if raw, err := os.ReadFile(memInfoPath); err == nil {
		var totalKB, availKB int
		for _, line := range strings.Split(string(raw), "\n") {
			if strings.HasPrefix(line, "MemTotal:") {
				_, _ = fmt.Sscanf(line, "MemTotal: %d kB", &totalKB)
			} else if strings.HasPrefix(line, "MemAvailable:") {
				_, _ = fmt.Sscanf(line, "MemAvailable: %d kB", &availKB)
			}
		}
		if totalKB > 0 {
			snap.MemTotalMB = totalKB / 1024
			usedKB := totalKB - availKB
			if usedKB < 0 {
				usedKB = 0
			}
			snap.MemUsedMB = usedKB / 1024
			snap.MemUsedPct = float64(usedKB) * 100.0 / float64(totalKB)
			if snap.MemUsedPct >= float64(cfg.MemoryHighPct) {
				snap.OOMRisk = true
				snap.DegradeBatchSize = true
				snap.RecommendedBatchSize = 1
				snap.Reason = fmt.Sprintf("unified_memory_pressure %.1f%% >= %d%%", snap.MemUsedPct, cfg.MemoryHighPct)
			} else if snap.MemUsedPct >= float64(cfg.MemoryDegradePct) {
				snap.DegradeBatchSize = true
				snap.RecommendedBatchSize = 1
				snap.Reason = fmt.Sprintf("degrade_batch_size_memory %.1f%% >= %d%%", snap.MemUsedPct, cfg.MemoryDegradePct)
			}
		}
	}

	// Read cgroup v2 memory.current if configured and present.
	if cfg.SlicePath != "" {
		if raw, err := os.ReadFile(filepath.Join(cfg.SlicePath, "memory.current")); err == nil {
			snap.CgroupActive = true
			if curBytes, perr := strconv.ParseInt(strings.TrimSpace(string(raw)), 10, 64); perr == nil {
				snap.CgroupCurrentMB = int(curBytes / (1024 * 1024))
				if cfg.MemoryMaxMB > 0 {
					cgPct := float64(snap.CgroupCurrentMB) * 100.0 / float64(cfg.MemoryMaxMB)
					if cgPct >= float64(cfg.MemoryHighPct) {
						snap.OOMRisk = true
						snap.Reason = fmt.Sprintf("cgroup_memory_pressure %dMB/%dMB (%.1f%%)", snap.CgroupCurrentMB, cfg.MemoryMaxMB, cgPct)
					}
				}
			}
		}
	}

	// Scan all SoC thermal zones and report peak temperature.
	if cfg.ThermalGlob != "" {
		if matches, err := filepath.Glob(cfg.ThermalGlob); err == nil && len(matches) > 0 {
			maxTemp := 0.0
			found := false
			for _, m := range matches {
				raw, err := os.ReadFile(m)
				if err != nil {
					continue
				}
				var val int
				if _, err := fmt.Sscanf(strings.TrimSpace(string(raw)), "%d", &val); err == nil && val > 0 {
					tempC := float64(val)
					if val > 1000 {
						tempC = float64(val) / 1000.0
					}
					if !found || tempC > maxTemp {
						maxTemp = tempC
						found = true
					}
				}
			}
			if found {
				snap.TempPeakC = maxTemp
				if maxTemp >= cfg.ThermalCritC {
					snap.ThermalCritical = true
					snap.DegradeBatchSize = true
					snap.RecommendedBatchSize = 1
					snap.Reason = fmt.Sprintf("thermal_critical %.1fC >= %.1fC", maxTemp, cfg.ThermalCritC)
				} else if maxTemp >= cfg.ThermalWarnC {
					snap.ThermalWarning = true
					snap.DegradeBatchSize = true
					snap.RecommendedBatchSize = 1
					if snap.Reason == "" {
						snap.Reason = fmt.Sprintf("degrade_batch_size_thermal %.1fC >= %.1fC", maxTemp, cfg.ThermalWarnC)
					}
				}
			}
		}
	}

	// Probe real GPU/NPU utilization from Linux sysfs nodes when available (-1.0 otherwise).
	gpuLoadPaths := []struct {
		path  string
		scale float64
	}{
		{"/sys/devices/gpu.0/load", 10.0},
		{"/sys/devices/platform/17000000.ga10b/load", 10.0},
		{"/sys/class/drm/card0/device/gpu_busy_percent", 1.0},
	}
	for _, gp := range gpuLoadPaths {
		if raw, err := os.ReadFile(gp.path); err == nil {
			var gval float64
			if _, serr := fmt.Sscanf(strings.TrimSpace(string(raw)), "%f", &gval); serr == nil && gval >= 0 {
				pct := gval / gp.scale
				if pct > 100.0 {
					pct = 100.0
				}
				snap.GPUUsedPct = pct
				break
			}
		}
	}

	if snap.MemTotalMB == 0 {
		if totalMB, usedMB, cpuPct, tempC := sampleOSTelemetry(); totalMB > 0 || cpuPct > 0 || tempC > 0 {
			snap.MemTotalMB = int(totalMB)
			snap.MemUsedMB = int(usedMB)
			snap.CPUUsedPct = cpuPct
			if totalMB > 0 {
				snap.MemUsedPct = (usedMB / totalMB) * 100.0
			}
			if snap.MemUsedPct >= float64(cfg.MemoryHighPct) {
				snap.OOMRisk = true
				snap.DegradeBatchSize = true
				snap.RecommendedBatchSize = 1
				snap.Reason = fmt.Sprintf("host_memory_high %.1f%% >= %d%%", snap.MemUsedPct, cfg.MemoryHighPct)
			} else if snap.MemUsedPct >= float64(cfg.MemoryDegradePct) {
				snap.DegradeBatchSize = true
				snap.RecommendedBatchSize = 1
				snap.Reason = fmt.Sprintf("degrade_batch_size_memory %.1f%% >= %d%%", snap.MemUsedPct, cfg.MemoryDegradePct)
			}
			if tempC > 0 && snap.TempPeakC < 0 {
				snap.TempPeakC = tempC
				if tempC >= cfg.ThermalCritC {
					snap.ThermalCritical = true
					snap.DegradeBatchSize = true
					snap.RecommendedBatchSize = 1
					snap.Reason = fmt.Sprintf("thermal_critical %.1fC >= %.1fC", tempC, cfg.ThermalCritC)
				} else if tempC >= cfg.ThermalWarnC {
					snap.ThermalWarning = true
					snap.DegradeBatchSize = true
					snap.RecommendedBatchSize = 1
					snap.Reason = fmt.Sprintf("degrade_batch_size_thermal %.1fC >= %.1fC", tempC, cfg.ThermalWarnC)
				}
			}
		}
	}

	return snap
}

func getEnvOr(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

func getEnvInt(key string, def int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}
