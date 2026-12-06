# Watchless. See README.md for what each target does.

ADAPTERS ?= real
PORT ?= 8765
# Optional local settings such as ANTHROPIC_BASE_URL and ANTHROPIC_API_KEY (gitignored).
ENV_FILE := $(if $(wildcard .env),--env-file .env)

PAGE_SOURCES := $(shell find frontend/src frontend/public -type f) \
	frontend/index.html frontend/vite.config.ts frontend/package.json frontend/bun.lock

.PHONY: install run dev gate

install:
	cd backend && uv sync
	cd frontend && bun install

# Bun only runs here, and only when the built page is out of date.
frontend/dist/index.html: $(PAGE_SOURCES)
	cd frontend && bun run build

run: frontend/dist/index.html
	WATCHLESS_ADAPTERS=$(ADAPTERS) WATCHLESS_PORT=$(PORT) uv run $(ENV_FILE) --project backend watchless

dev:
	(trap 'kill 0' INT TERM EXIT; \
	 WATCHLESS_ADAPTERS=$(ADAPTERS) WATCHLESS_PORT=$(PORT) uv run $(ENV_FILE) --project backend watchless & \
	 cd frontend && WATCHLESS_PORT=$(PORT) bun run dev)

gate:
	cd backend && uv run ruff format --check . && uv run ruff check . && uv run pyright && uv run pytest -q
	cd frontend && bun run check && bun run lint && bun run build
	cd frontend && WATCHLESS_E2E_PORT=$$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])') bun run e2e
