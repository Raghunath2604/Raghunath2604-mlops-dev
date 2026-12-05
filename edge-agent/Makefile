VERSION ?= 0.7.0
LDFLAGS := -s -w -X main.AgentVersion=$(VERSION)
BUILD_FLAGS := -trimpath -ldflags="$(LDFLAGS)"

.PHONY: test build build-arm64 build-amd64 check-size clean

test:
	go test -v -race ./...

build:
	CGO_ENABLED=0 go build $(BUILD_FLAGS) -o dist/mlops-agent .

build-arm64:
	CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build $(BUILD_FLAGS) -o dist/mlops-agent-linux-arm64 .
	@if command -v upx >/dev/null 2>&1; then upx --best --lzma dist/mlops-agent-linux-arm64; fi
	@ls -lh dist/mlops-agent-linux-arm64

build-amd64:
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build $(BUILD_FLAGS) -o dist/mlops-agent-linux-amd64 .
	@if command -v upx >/dev/null 2>&1; then upx --best --lzma dist/mlops-agent-linux-amd64; fi
	@ls -lh dist/mlops-agent-linux-amd64

check-size: build-arm64 build-amd64
	@python3 -c "import os, hashlib, sys; [print(f'{p}: {os.path.getsize(p)/1024/1024:.2f} MB sha256={hashlib.sha256(open(p,\"rb\").read()).hexdigest()}') or (sys.exit(1) if os.path.getsize(p) > 12*1024*1024 else None) for p in ['dist/mlops-agent-linux-arm64','dist/mlops-agent-linux-amd64']]"

clean:
	rm -rf dist/
