package main

import (
	"os"
	"regexp"
	"strconv"
	"strings"
)

// GPUFault describes a real NVIDIA Xid or kernel hardware fault parsed from host logs.
type GPUFault struct {
	Code     int    `json:"code"`
	PCI      string `json:"pci,omitempty"`
	Category string `json:"category"`
	Severity string `json:"severity"` // warning | critical
	Raw      string `json:"raw"`
}

var nvidiaXidRe = regexp.MustCompile(`NVRM:\s*Xid\s*\(([^)]+)\):\s*(\d+)`)

func classifyNvidiaXid(code int) (category, severity string) {
	switch code {
	case 31:
		return "mmu_fault", "warning"
	case 43:
		return "gpu_stopped_processing", "warning"
	case 45:
		return "preemptive_cleanup", "warning"
	case 48:
		return "double_bit_ecc_error", "critical"
	case 61:
		return "internal_mcu_breakpoint", "critical"
	case 62:
		return "internal_mcu_halt", "critical"
	case 79:
		return "gpu_fallen_off_bus", "critical"
	case 94:
		return "contained_ecc_error", "warning"
	case 95:
		return "uncontained_ecc_error", "critical"
	case 119:
		return "gsp_rpc_timeout", "critical"
	default:
		return "nvidia_xid", "warning"
	}
}

// ParseNvidiaXidLines extracts NVIDIA Xid hardware faults from kernel/syslog text
// so operators can distinguish GPU silicon/PCIe failures from bad model weights.
func ParseNvidiaXidLines(text string) []GPUFault {
	var faults []GPUFault
	for _, line := range strings.Split(text, "\n") {
		m := nvidiaXidRe.FindStringSubmatch(line)
		if len(m) != 3 {
			continue
		}
		code, err := strconv.Atoi(m[2])
		if err != nil {
			continue
		}
		cat, sev := classifyNvidiaXid(code)
		raw := strings.TrimSpace(line)
		if len(raw) > 220 {
			raw = raw[:220]
		}
		faults = append(faults, GPUFault{
			Code:     code,
			PCI:      strings.TrimSpace(m[1]),
			Category: cat,
			Severity: sev,
			Raw:      raw,
		})
	}
	return faults
}

// ProbeGPUFaults reads the tail of standard Linux kernel logs (zero sudo, zero failure if unreadable).
func ProbeGPUFaults() []GPUFault {
	const tailBytes = 256 * 1024
	for _, p := range []string{"/var/log/kern.log", "/var/log/syslog"} {
		f, err := os.Open(p)
		if err != nil {
			continue
		}
		fi, serr := f.Stat()
		if serr == nil && fi.Size() > tailBytes {
			_, _ = f.Seek(fi.Size()-tailBytes, 0)
		}
		buf := make([]byte, tailBytes)
		n, _ := f.Read(buf)
		_ = f.Close()
		if n > 0 {
			if faults := ParseNvidiaXidLines(string(buf[:n])); len(faults) > 0 {
				return faults
			}
		}
	}
	return nil
}

func promEscapeLabel(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, "\n", `\n`)
	return strings.ReplaceAll(s, `"`, `\"`)
}
