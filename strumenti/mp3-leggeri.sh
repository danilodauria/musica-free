#!/bin/bash
# Crea le versioni leggere (128 kbps) da ascoltare sul sito, accanto agli MP3 originali
# (320 kbps, quelli che si scaricano). Aggiorna anche il campo file_mp3_leggero in catalogo.json.
# Uso: bash strumenti/mp3-leggeri.sh   (serve ffmpeg e python3)
set -e
cd "$(dirname "$0")/.."

for f in archivio/*/*/mp3/*.mp3; do
  [ -e "$f" ] || continue
  d="${f/\/mp3\//\/mp3-leggeri\/}"
  mkdir -p "$(dirname "$d")"
  ffmpeg -v error -y -i "$f" -codec:a libmp3lame -b:a 128k -ar 44100 -ac 2 "$d"
  echo "fatto $d"
done

python3 - <<'PY'
import json, collections
c = json.load(open('catalogo.json'), object_pairs_hook=collections.OrderedDict)
for b in c['brani']:
    if 'file_mp3_leggero' in b:
        continue
    nuovo = collections.OrderedDict()
    for k, v in b.items():
        nuovo[k] = v
        if k == 'file_mp3':
            nuovo['file_mp3_leggero'] = v.replace('/mp3/', '/mp3-leggeri/')
    b.clear(); b.update(nuovo)
json.dump(c, open('catalogo.json', 'w'), ensure_ascii=False, indent=2)
open('catalogo.json', 'a').write('\n')
print('catalogo.json aggiornato con file_mp3_leggero')
PY
echo "Fatto: versioni leggere in archivio/*/*/mp3-leggeri/"
