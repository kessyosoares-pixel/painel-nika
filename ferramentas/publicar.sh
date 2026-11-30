#!/usr/bin/env bash
# Publica o estado atual do repositório como UM ÚNICO commit (sem histórico),
# para que versões antigas do index.html não fiquem acessíveis no GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
MSG="${1:-Atualiza painel}"
git checkout -q --orphan publicacao
git add -A
git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -qm "$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01M4MAiQwDnbj3TDySD2owUJ"
git branch -D main >/dev/null 2>&1 || true
git branch -m main
git push -f origin main 2>&1 | grep -v "negotiation" || true
git log --oneline | wc -l | xargs echo "commits no histórico:"
