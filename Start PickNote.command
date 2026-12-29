#!/bin/zsh
cd -- "${0:A:h}" || exit 1
picknote_node="$(command -v node)"
if [[ -z "$picknote_node" ]]; then
  for picknote_candidate in "$HOME"/.nvm/versions/node/*/bin/node(N); do picknote_node="$picknote_candidate"; done
fi
if [[ -z "$picknote_node" || ! -x "$picknote_node" ]]; then
  print 'Node is unavailable. Reuse your installed Node 22+ and retry.'
  read -k 1 '?Press any key to close.'
  exit 1
fi
"$picknote_node" --import tsx scripts/personal-launcher.ts start
picknote_result=$?
if (( picknote_result )); then read -k 1 '?Startup failed. Press any key to close.'; fi
exit $picknote_result
