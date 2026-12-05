package main

import (
	"fmt"
	"net"
	"os"
	"strconv"
	"time"
)

// SystemdNotifier sends readiness and watchdog keepalives via NOTIFY_SOCKET
// without requiring cgo or external systemd C bindings.
type SystemdNotifier struct {
	socketPath string
	watchdog   time.Duration
}

// NewSystemdNotifier reads NOTIFY_SOCKET and WATCHDOG_USEC from the environment.
func NewSystemdNotifier() *SystemdNotifier {
	sock := os.Getenv("NOTIFY_SOCKET")
	var wd time.Duration
	if raw := os.Getenv("WATCHDOG_USEC"); raw != "" {
		if usec, err := strconv.ParseInt(raw, 10, 64); err == nil && usec > 0 {
			// Notify at half the configured systemd watchdog interval.
			wd = time.Duration(usec) * time.Microsecond / 2
			if wd < 500*time.Millisecond {
				wd = 500 * time.Millisecond
			}
		}
	}
	return &SystemdNotifier{
		socketPath: sock,
		watchdog:   wd,
	}
}

// Enabled reports whether systemd service notification socket is configured.
func (s *SystemdNotifier) Enabled() bool {
	return s != nil && s.socketPath != ""
}

// WatchdogInterval returns the keepalive ping interval requested by systemd.
func (s *SystemdNotifier) WatchdogInterval() time.Duration {
	if s == nil || s.watchdog <= 0 {
		return 0
	}
	return s.watchdog
}

// Notify dispatches a raw systemd sd_notify state string (e.g., "READY=1").
func (s *SystemdNotifier) Notify(state string) error {
	if !s.Enabled() {
		return nil
	}
	addr := &net.UnixAddr{Name: s.socketPath, Net: "unixgram"}
	conn, err := net.DialUnix("unixgram", nil, addr)
	if err != nil {
		return fmt.Errorf("sd_notify dial %q: %w", s.socketPath, err)
	}
	defer conn.Close()
	if _, err := conn.Write([]byte(state)); err != nil {
		return fmt.Errorf("sd_notify write: %w", err)
	}
	return nil
}

// Ready marks daemon initialization complete and sets optional status line.
func (s *SystemdNotifier) Ready(status string) error {
	if status != "" {
		return s.Notify("READY=1\nSTATUS=" + status)
	}
	return s.Notify("READY=1")
}

// Watchdog pings the systemd watchdog supervisor.
func (s *SystemdNotifier) Watchdog(status string) error {
	if status != "" {
		return s.Notify("WATCHDOG=1\nSTATUS=" + status)
	}
	return s.Notify("WATCHDOG=1")
}

// Stopping alerts systemd before a controlled shutdown.
func (s *SystemdNotifier) Stopping() error {
	return s.Notify("STOPPING=1\nSTATUS=Shutting down mlops-agent cleanly")
}
