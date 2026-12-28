#!/usr/bin/env python3
"""Rimisura i tempi del karaoke usando la traccia vocale separata (Demucs).

Uso:
  1) separare la voce di ogni brano:  python -m demucs -n htdemucs --two-stems=vocals -o /tmp/stems <file.wav>
  2) lanciare:  python strumenti/rimisura-tempi.py [cartella_stems] [--scrivi]

Senza --scrivi mostra solo il confronto; con --scrivi aggiorna catalogo.json.
La traccia vocale viene divisa in fraseggi cantati (energia della voce);
le righe sono distribuite sui fraseggi in proporzione alle sillabe.
I tempi restano quelli misurati (inizio del fraseggio cantato): le pause
strumentali non vengono compresse, altrimenti la riga si accenderebbe
prima che il cantante la canti. Le targhette [Strofa] restano subito
prima della riga che segue.
"""
import json, os, re, sys

import numpy as np
import soundfile as sf

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAT_PATH = os.path.join(BASE, 'catalogo.json')
STEMS = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else '/tmp/stems'
SCRIVI = '--scrivi' in sys.argv
GAP_MAX = 6.0
GAP_NUOVO = 2.0


def busta(x, sr, hop_s=0.02):
    hop = int(sr * hop_s)
    n = len(x) // hop
    return np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(axis=1) + 1e-12)


def frasi(e, dt=0.02, giu=8.0, isteresi=3.0, gap=0.35, minlen=0.25):
    db = 20 * np.log10(e + 1e-9)
    soglia = np.percentile(db, 99) - giu
    att = np.zeros(len(db), bool)
    on = False
    for i in range(len(db)):
        if not on and db[i] > soglia:
            on = True
        elif on and db[i] < soglia - isteresi:
            on = False
        att[i] = on
    pezzi = []
    ini = None
    for i, a in enumerate(att):
        if a and ini is None:
            ini = i * dt
        if not a and ini is not None:
            pezzi.append([ini, i * dt])
            ini = None
    if ini is not None:
        pezzi.append([ini, len(att) * dt])
    uniti = []
    for p in pezzi:
        if uniti and p[0] - uniti[-1][1] < gap:
            uniti[-1][1] = p[1]
        else:
            uniti.append(p)
    return [p for p in uniti if p[1] - p[0] >= minlen]


def sezione(r):
    return bool(re.match(r'^\[.+\]$', r.strip()))


def peso(r):
    t = re.sub(r"[^a-zàèéìòù\s']", ' ', r.lower())
    return max(3, sum(len(re.findall(r'[aeiouàèéìòù]+', w)) for w in t.split()))


def allinea(righe, pezzi, durata):
    tempi = [None] * len(righe)
    cant = [p for p in pezzi if p[1] - p[0] >= 0.45] or pezzi
    totale = sum(p[1] - p[0] for p in cant)
    cantabili = [i for i, r in enumerate(righe) if not sezione(r)]
    if not cantabili:
        return tempi
    pesi = [peso(righe[i]) for i in cantabili]
    totp = sum(pesi)
    if not totp:
        pesi = [1] * len(cantabili)
        totp = len(cantabili)
    per = [[] for _ in cant]
    acc = 0.0
    for k, i in enumerate(cantabili):
        t = (acc / totp) * totale
        s = 0
        a = 0.0
        while s < len(cant) - 1:
            d = cant[s][1] - cant[s][0]
            if t <= a + d:
                break
            a += d
            s += 1
        per[s].append((i, pesi[k]))
        acc += pesi[k]
    for s, elenco in enumerate(per):
        if not elenco:
            continue
        d = cant[s][1] - cant[s][0]
        somma = sum(p for _, p in elenco) or 1
        prima = 0.0
        for i, p in elenco:
            dentro = (prima / somma) * 0.92
            tempi[i] = cant[s][0] + d * dentro
            prima += p
    # due versi non entrano quasi insieme
    ultimo = -99.0
    for i in cantabili:
        if tempi[i] < ultimo + 0.45:
            tempi[i] = ultimo + 0.45
        ultimo = tempi[i]
    return tempi


def sistema(righe, tempi, durata):
    """Arrotonda, sistema le targhette e tiene i tempi entro la durata del brano."""
    tempi = [None if t is None else round(float(t), 2) for t in tempi]
    # targhette
    for j in range(len(righe) - 1, -1, -1):
        if tempi[j] is not None:
            continue
        dopo = j + 1
        while dopo < len(righe) and tempi[dopo] is None:
            dopo += 1
        if dopo < len(righe):
            tempi[j] = max(0.0, round(tempi[dopo] - 0.15, 2))
        elif j > 0 and tempi[j - 1] is not None:
            tempi[j] = round(tempi[j - 1] + 2.0, 2)
        else:
            tempi[j] = 0.0
    for z in range(1, len(tempi)):
        if tempi[z] < tempi[z - 1]:
            tempi[z] = tempi[z - 1]
    # nessun tempo oltre la durata del brano
    if durata:
        for z in range(len(tempi)):
            if tempi[z] > durata:
                tempi[z] = round(durata, 2)
    return tempi


def pausa_dopo(riga):
    """Durata stimata di una riga cantata: circa 0,3 s per sillaba."""
    return min(8.0, max(1.5, 0.3 * peso(riga)))


def conta_ritardi(righe, tempi):
    """Righe che partono oltre 6 s dopo la fine stimata della riga cantata prima."""
    n = 0
    prec = None
    prec_i = -1
    for i, t in enumerate(tempi or []):
        if i >= len(righe) or sezione(righe[i]):
            continue
        if prec is not None:
            fine = prec + pausa_dopo(righe[prec_i])
            if t - fine > GAP_MAX:
                n += 1
        prec = t
        prec_i = i
    return n


def main():
    cat = json.load(open(CAT_PATH, encoding='utf-8'))
    modificati = 0
    tot_prima = tot_dopo = 0
    for b in cat['brani']:
        nome = b['file_mp3'].split('/')[-1][:-4]
        wav = os.path.join(STEMS, 'htdemucs', nome, 'vocals.wav')
        if not os.path.exists(wav):
            print('MANCA   %-30s (voce non trovata)' % b['id'])
            continue
        v, sr = sf.read(wav, dtype='float32', always_2d=True)
        mono = v.mean(axis=1)
        dur = len(mono) / sr
        pezzi = frasi(busta(mono, sr))
        righe = [r.strip() for r in b['testo'].split('\n') if r.strip()]
        nuovi = sistema(righe, allinea(righe, pezzi, dur), dur)
        vecchi = b.get('tempi') or []
        prima = conta_ritardi(righe, vecchi)
        dopo = conta_ritardi(righe, nuovi)
        tot_prima += prima
        tot_dopo += dopo
        diff = sum(1 for i in range(min(len(vecchi), len(nuovi))) if abs(vecchi[i] - nuovi[i]) > 0.05)
        print('%-30s %5.1fs  frasi %2d  righe %2d  pause>6s: %2d -> %2d  tempi cambiati: %2d' % (
            b['id'], dur, len(pezzi), len(righe), prima, dopo, diff))
        if SCRIVI:
            if len(nuovi) != len(righe):
                print('   SALTO: numero tempi diverso dalle righe')
                continue
            b['tempi'] = nuovi
            modificati += 1
    print('\nPause oltre 6 s (dopo la fine stimata della riga prima): prima %d, dopo %d' % (tot_prima, tot_dopo))
    if SCRIVI:
        json.dump(cat, open(CAT_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        open(CAT_PATH, 'a', encoding='utf-8').write('\n')
        print('\nSalvati i tempi di %d brani in catalogo.json' % modificati)
    else:
        print('\nProva senza modifiche (aggiungi --scrivi per salvare)')


if __name__ == '__main__':
    main()
