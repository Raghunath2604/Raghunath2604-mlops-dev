package main

import "testing"

type fakeABIFS struct {
	files map[string]string
}

func (f fakeABIFS) Exists(path string) bool {
	_, ok := f.files[path]
	return ok
}

func (f fakeABIFS) ReadFile(path string) ([]byte, error) {
	v, ok := f.files[path]
	if !ok {
		return nil, &fakeNotFoundError{path}
	}
	return []byte(v), nil
}

func (f fakeABIFS) LookPath(string) bool { return false }

type fakeNotFoundError struct{ p string }

func (e *fakeNotFoundError) Error() string { return "not found: " + e.p }

func TestProbeHardwareCapturesDriverABIVersions(t *testing.T) {
	fs := fakeABIFS{files: map[string]string{
		"/etc/nv_tegra_release":      "# R36 (release), REVISION: 3.0\n",
		"/proc/device-tree/model":    "NVIDIA Orin NX\x00",
		"/proc/sys/kernel/osrelease": "5.15.136-tegra\n",
		"/usr/local/cuda/version.json": `{
  "cuda": { "name": "CUDA SDK", "version": "12.2.140" }
}`,
		"/sys/module/hailo_pci/version": "4.18.0\n",
	}}
	p := ProbeHardware(fs)
	if p.DriverVersions["l4t"] != "# R36 (release), REVISION: 3.0" {
		t.Fatalf("unexpected l4t: %q", p.DriverVersions["l4t"])
	}
	if p.DriverVersions["kernel"] != "5.15.136-tegra" {
		t.Fatalf("unexpected kernel: %q", p.DriverVersions["kernel"])
	}
	if p.DriverVersions["cuda"] != "12.2.140" {
		t.Fatalf("unexpected cuda: %q", p.DriverVersions["cuda"])
	}
	if p.DriverVersions["hailo"] != "4.18.0" {
		t.Fatalf("unexpected hailo: %q", p.DriverVersions["hailo"])
	}
}
