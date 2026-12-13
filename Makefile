.DEFAULT_GOAL := deploy

UNAME_S := $(shell uname -s)
XDG_CONFIG_HOME ?= $(HOME)/.config
ifeq ($(strip $(XDG_CONFIG_HOME)),)
XDG_CONFIG_HOME := $(HOME)/.config
endif

ifeq ($(UNAME_S),Darwin)
LAZYGIT_CONFIG_DIR := $(HOME)/Library/Application Support/lazygit
GHOSTTY_TARGET := deploy-ghosty
else ifeq ($(UNAME_S),Linux)
LAZYGIT_CONFIG_DIR := $(XDG_CONFIG_HOME)/lazygit
else
$(error Unsupported platform: $(UNAME_S). Use macOS or Ubuntu Linux)
endif

.PHONY: deploy clean-legacy clean-nvim deploy-editorconfig deploy-ghosty deploy-atuin deploy-lazygit deploy-nvim deploy-zsh deploy-opencode

clean-nvim:
	@if [ "$(UNAME_S)" = Darwin ]; then \
		brew reinstall neovim; \
	else \
		sudo apt-get install --reinstall neovim; \
	fi
	rm -rf "$(HOME)/.local/share/nvim/"

deploy-editorconfig:
	cp -f nvim/.editorconfig "$(HOME)/.editorconfig"

ifeq ($(UNAME_S),Darwin)
deploy-ghosty:
	mkdir -p "$(HOME)/Library/Application Support/com.mitchellh.ghostty"
	cp -f ghosty/ghosty.config "$(HOME)/Library/Application Support/com.mitchellh.ghostty/config"
else
deploy-ghosty:
	@echo "Skipping Ghostty on Ubuntu Server."
endif

deploy-atuin:
	mkdir -p "$(XDG_CONFIG_HOME)/atuin"
	cp -f shell/atuin.config "$(XDG_CONFIG_HOME)/atuin/config.toml"

deploy-lazygit:
	mkdir -p "$(LAZYGIT_CONFIG_DIR)" "$(HOME)/.local/bin"
	cp -f lazygit/lazygit.config "$(LAZYGIT_CONFIG_DIR)/config.yml"
	cp -f lazygit/codex-commit-message.sh "$(HOME)/.local/bin/codex-commit-message.sh"

deploy-nvim:
	rm -rf "$(XDG_CONFIG_HOME)/nvim"
	mkdir -p "$(XDG_CONFIG_HOME)/nvim"
	cp -R ./nvim/. "$(XDG_CONFIG_HOME)/nvim/"

deploy-zsh:
	cp -f shell/.zshrc "$(HOME)/.zshrc"

deploy-opencode:
	mkdir -p "$(XDG_CONFIG_HOME)/opencode"
	cp -f opencode/opencode.jsonc "$(XDG_CONFIG_HOME)/opencode/opencode.jsonc"
	cp -f opencode/opencode.cli.json "$(XDG_CONFIG_HOME)/opencode/cli.json"

# Last revision that shipped the old skills, commands and helpers.
clean-legacy:
	@set -eu; \
	tmp=$$(mktemp -d); trap 'rm -rf "$$tmp"' EXIT; \
	if ! git archive 6094db4999b00fb3b8efad8b34475f349c8c9efc skills commands scripts/opencode-worktree.sh lazygit/opencode-commit-message.sh > "$$tmp/old.tar" 2>/dev/null; then \
		echo "Skipping legacy cleanup (old revision unavailable)." >&2; exit 0; \
	fi; \
	tar -xf "$$tmp/old.tar" -C "$$tmp"; \
	remove_legacy() { \
		if [ -L "$$2" ]; then echo "Keeping symlink $$2"; \
		elif [ -e "$$2" ]; then \
			if { ( [ -f "$$tmp/$$1" ] && [ -f "$$2" ] ) || ( [ -d "$$tmp/$$1" ] && [ -d "$$2" ] ); } && \
				[ -z "$$(find "$$2" -type l -print)" ] && diff -qr "$$tmp/$$1" "$$2" >/dev/null; then \
				rm -rf "$$2"; echo "Removed $$2"; \
			else echo "Keeping modified $$2"; fi; \
		fi; \
	}; \
	oc="$(XDG_CONFIG_HOME)/opencode"; \
	for root in "$(HOME)/.agents" "$(HOME)/.claude" "$(HOME)/.gemini/config" "$(HOME)/.grok" "$$oc"; do \
		remove_legacy skills/develop "$$root/skills/develop"; \
	done; \
	for path in skills/unslop commands/save.md commands/wt-start.md commands/wt-stop.md scripts/opencode-worktree.sh; do \
		remove_legacy "$$path" "$$oc/$$path"; \
	done; \
	remove_legacy lazygit/opencode-commit-message.sh "$(HOME)/.local/bin/opencode-commit-message.sh"; \
	link="$(HOME)/.local/bin/develop-flow"; \
	if [ "$$(readlink "$$link" || true)" = "$(HOME)/.agents/skills/develop/scripts/flow.ts" ]; then \
		rm "$$link"; echo "Removed $$link"; \
	fi

deploy: clean-legacy deploy-editorconfig deploy-atuin deploy-lazygit $(GHOSTTY_TARGET) deploy-nvim deploy-opencode deploy-zsh
	@echo "Configuration deployed for $(UNAME_S). Open a new shell to load .zshrc."
