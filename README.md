# Terminal configuration

Run this command from the repository:

```sh
make deploy
```

`make` runs the same deployment by default. The Makefile detects the platform with `uname`.

- macOS: deploys all configurations, including Ghostty and Lazygit's native application-support path.
- Ubuntu Server: deploys terminal configurations under `${XDG_CONFIG_HOME:-$HOME/.config}` and skips Ghostty.
- Both: installs the Lazygit commit-message helper under `~/.local/bin`.

Deployment copies configuration files. It does not install applications or change your login shell.
Existing configuration files are overwritten. Neovim's configuration is replaced, and OpenCode commands and skills are synchronized with deletion.
Open a new shell after deployment.

OpenCode settings are stored in `opencode/opencode.jsonc`. Its terminal interface settings are stored in `opencode/opencode.cli.json` and deployed as `${XDG_CONFIG_HOME:-$HOME/.config}/opencode/cli.json`.
The interface settings preserve automatic permission acceptance (`session.permissions: "autoaccept"`).

## Files

- `shell/`: Zsh and Atuin configuration.
- `ghosty/`: Ghostty configuration and terminal palette.
- `lazygit/`: Lazygit configuration and OpenCode commit-message helper.
- `nvim/`: Neovim configuration and `.editorconfig`, also deployed to `~/.editorconfig`.
- `opencode/`: OpenCode configuration and terminal interface settings.
- `commands/`: OpenCode commands.
- `skills/`: OpenCode skills.

## Requirements

Install `make` and `rsync` before deployment. On Ubuntu:

```sh
sudo apt-get update
sudo apt-get install make rsync zsh
```

Install the applications you want to use separately: Neovim, Atuin, Lazygit, Delta, OpenCode, Zoxide, and Eza.
The Lazygit commit-message command requires OpenCode and Python 3. It uses the shared local OpenCode service and creates an archived session for each message.
Zsh works without Oh My Zsh, Zoxide, Atuin, or Eza. It enables these integrations when available.
Neovim plugins can require a newer Neovim version than Ubuntu's default package provides.

Individual targets such as `make deploy-nvim` and `make deploy-zsh` are also available.
`make clean-nvim` reinstalls Neovim through Homebrew on macOS or apt on Ubuntu, then removes its local data.

## Develop a ticket

Run `make deploy-develop` for just this workflow. The default `make deploy` includes it.
Install Git and Bun on the machine running the agent and put `~/.local/bin` on PATH.
The target synchronizes only the `develop` subdirectory of each skill root and installs
`develop-flow`. Edit the source in [skills/develop](skills/develop/SKILL.md) and redeploy.

| Harness | Skill root |
| --- | --- |
| Codex | `~/.agents/skills` |
| Claude Code | `~/.claude/skills` |
| Antigravity | `~/.gemini/config/skills` |
| Grok Build | `~/.grok/skills` |
| OpenCode | `$XDG_CONFIG_HOME/opencode/skills` (defaults under `~/.config`) |

### Start in T3 Code

Connect GitHub in Settings → Source control & issues.
Open a fresh thread in the target project's own ticket worktree. Link one GitHub issue
and enter `$develop` in Codex, or use `$develop #142` or
`$develop https://github.com/OWNER/REPO/issues/142`. Approve the proposed scope
in the parent thread. Once the PR is ready and checks pass, the supervisor shows
evidence for the verified commit and asks you to review it. For UI work, include
“show me the result in the T3 browser” in the request to get a screenshot or
short recording when available. Other changes use focused checks or sample output.
The CLI requires recorded evidence for that commit before requesting review. Accepting it or asking to merge authorizes
a squash merge of that exact commit, subject to repository protections.
Requesting changes or updating the PR head triggers another review and approval. To resume, invoke the skill again with the same issue.
Other harnesses can use their skill picker or an explicit prompt such as
“Read ~/.agents/skills/develop/SKILL.md and run the develop workflow for #142.”
For T3 providers without skill discovery, use that prompt in the project thread.

The supervisor drives the tools. The CLI validates the task graph and transitions,
stores evidence and computes ready tasks. It does not run agents, validate remote
approvals or monitor events by itself. There is no background service or webhook.
T3 delegation, checkouts, PR watches and issue access depend on available tools.
Standalone harnesses can fall back to serial work with a human review.

### Step prompts and model selection

Edit [the eight prompts](skills/develop/prompts) and run `make deploy-develop`.
Analysis, integration, verification and delivery run in the supervisor thread.
Architect, worker, reviewer and refactor each have a YAML header. Uncomment either
or both settings in the corresponding prompt to override the thread defaults.

```yaml
---
model: gpt-6.3-astra
reasoning: high
---
```

Only `model` and `reasoning` are accepted. Use exact model IDs. The CLI reads
the headers next to the skill's script. The installed executable links to
`~/.agents/skills/develop/scripts/flow.ts`. Redeployment replaces installed prompts.
Move any old per-role settings into their respective headers before deploying.

The supervisor supplies the live catalog to `develop-flow --resolve ROLE` via stdin.
Omitting the model keeps the thread's provider and model. For an explicit model
the resolver prefers the thread's provider when eligible, then the sole eligible
provider. If several remain, select one in T3 or choose another model. The resolver
maps reasoning to the advertised option and rejects unsupported values.

### Inspect a run

```sh
develop-flow --help
develop-flow init https://github.com/OWNER/REPO/issues/142
develop-flow status
```

Initialization binds the issue to the current worktree across shell sessions.
Git stores the default in `develop-issue` under that worktree's Git directory.
A completed run can be replaced by initializing the next issue. An active
binding cannot be overwritten. For concurrent tickets in one checkout use
`develop-flow --issue URL init` and `develop-flow --issue URL status`, repeating
`--issue URL` on every state command. This leaves the binding unchanged.
The original URL-first syntax also works as an explicit override.

Each Git clone stores its own local database under the Git common directory
at `develop/runs.sqlite`. Linked worktrees share it. The canonical issue URL
identifies a run. Keep one supervisor per URL. The database includes requirements,
task details, results and history. Treat it as private. It stays out of commits.
Run `make test` with Python 3, Git, Bun and rsync to exercise isolated local runs.
