#!/bin/bash
# 딴짓 기입장을 ddanzit.pages.dev에 올린다. (깃허브에 푸시해도 자동으로 올라가지 않는다)
#   ./deploy.sh          커밋한 내용(HEAD)을 실제 사이트에 올린다
#   ./deploy.sh local    고치는 중인 파일을 이 컴퓨터에서만 띄운다: http://localhost:8788
# 공개할 파일은 site/에 담고, functions/는 명령을 실행하는 폴더에 둬야 공유 주소가 함께 올라간다.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
if [ "${1:-}" = local ]; then git ls-files -co --exclude-standard -z | xargs -0 tar -cf - | tar -xf - -C "$work"
else git archive HEAD | tar -xf - -C "$work"; fi
cd "$work"
mkdir site
cp -R index.html app.js style.css robots.txt assets site/
export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false
if [ "${1:-}" = local ]; then exec npx --yes wrangler@4.177.0 pages dev site --port 8788 --compatibility-date 2026-12-01
else npx --yes wrangler@4.177.0 pages deploy site --project-name ddanzit --branch main; fi
