# autoprompter — development workflow
# Usage: make <target>
# Requires: uv (https://docs.astral.sh/uv/), pnpm (https://pnpm.io/)

.PHONY: help install database backend frontend test lint migrate

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

install: ## Install all dependencies (backend + frontend)
	cd backend && uv sync --python 3.11
	cd frontend && pnpm install

database: ## Start PostgreSQL with Docker Compose
	docker compose up -d

backend: ## Start FastAPI backend server (port 8000)
	cd backend && uv run --python 3.11 uvicorn main:app --reload --host 0.0.0.0 --port 8000

frontend: ## Start Astro frontend dev server (port 4321)
	cd frontend && pnpm dev

test: ## Run backend tests
	cd backend && uv run --python 3.11 pytest

migrate: ## Apply backend database migrations
	cd backend && uv run --python 3.11 alembic upgrade head

lint: ## Placeholder for future linting
	@echo "Lint targets not yet configured"
