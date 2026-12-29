.PHONY: help demo attack accident down logs test
.DEFAULT_GOAL := help
PYTHON ?= python3

help: ## Show this help
	@grep -E '^[a-z]+:.*##' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

demo: ## Build and start the demo
	./demo/demo_up.sh

attack: ## Fake flood on one sensor (T6)
	./demo/demo_attack.sh t6

accident: ## Real traffic accident (T2)
	./demo/demo_attack.sh t2

down: ## Stop the demo and remove its volumes
	./demo/demo_down.sh

logs: ## Service logs with credentials masked
	./demo/demo_logs.sh

test: ## Unit tests (pip install -r twin/requirements-dev.txt first)
	cd twin && $(PYTHON) -m pytest -q
