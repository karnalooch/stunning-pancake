#!/usr/bin/env python3
"""DS04-T01: deterministic inventory of icons and graphics in the 4VELO prototypes.

Static scan only (no browser, no network, no writes outside --out).
Usage:
  python inventory.py PROTOTYPES_DIR --out inventory.json   # (re)generate
  python inventory.py PROTOTYPES_DIR --out fresh.json --check inventory.json  # both are allowed together
  python inventory.py PROTOTYPES_DIR --check inventory.json # CI: fail on a11y invariants (svg name, img alt); drift vs snapshot only reported
Output contains no timestamps and no user data, so the same sources give the same bytes.
PNG metadata: only chunk NAMES and sizes are reported, never chunk values (privacy).
"""
import argparse, hashlib, json, re, struct, sys, unicodedata
from pathlib import Path

SCAN_EXT = {'.html', '.js', '.css'}
SKIP_PARTS = {'tests', 'evidence', 'previews', 'node_modules', '__pycache__'}
SKIP_NAMES = {'check-ds01.cjs', 'ds01-zoom.py'}
ASSET_DIR = 'e5-10/assets'
BRAND_PNG = ['logo', 'hero', 'guide', 'medal']
# Characters that read as icons when used as text (arrows, ticks, crosses, bullets, shapes, dingbats, emoji).
ICON_RANGES = [(0x2190, 0x21FF), (0x2300, 0x23FF), (0x25A0, 0x27BF), (0x2B00, 0x2BFF),
               (0x1F000, 0x1FAFF), (0x2022, 0x2022), (0x2039, 0x203A), (0x00D7, 0x00D7),
               (0x00AB, 0x00AB), (0x00BB, 0x00BB), (0x2713, 0x2717)]
NOT_ICON = {'·', '—', '–', '…', '„', '”', '’'}  # separators / punctuation


def rel(p, root):
    return p.relative_to(root).as_posix()


def source_files(root):
    for p in sorted(root.rglob('*')):
        if not p.is_file() or p.suffix not in SCAN_EXT or p.name in SKIP_NAMES:
            continue
        if SKIP_PARTS & set(p.relative_to(root).parts):
            continue
        yield p


def line_of(text, idx):
    return text.count('\n', 0, idx) + 1


def attr(tag, name):
    m = re.search(r'\b' + name + r'=("([^"]*)"|\'([^\']*)\')', tag)
    if not m:
        return None
    return m.group(2) if m.group(2) is not None else m.group(3)


def snippet(text, idx, width=200):
    s = text[idx: idx + width].split('\n')[0]
    return s


def png_info(path):
    d = path.read_bytes()
    if d[:8] != b'\x89PNG\r\n\x1a\n':
        return None
    i, chunks, w, h = 8, [], 0, 0
    while i < len(d):
        n, = struct.unpack('>I', d[i:i + 4])
        t = d[i + 4:i + 8].decode('latin1')
        if t == 'IHDR':
            w, h = struct.unpack('>II', d[i + 8:i + 16])
        if t != 'IDAT':
            chunks.append({'chunk': t, 'bytes': n})
        i += 12 + n
    return {'width': w, 'height': h, 'bytes': len(d), 'sha256': hashlib.sha256(d).hexdigest(), 'chunks': chunks}


def decode_rgba(path):
    """Minimal stdlib PNG decoder (8-bit RGBA, non-interlaced) so CI needs no Pillow."""
    import zlib
    d = path.read_bytes()
    i, idat, w, h = 8, b'', 0, 0
    while i < len(d):
        n, = struct.unpack('>I', d[i:i + 4])
        t = d[i + 4:i + 8]
        if t == b'IHDR':
            w, h, depth, ctype, _, _, il = struct.unpack('>IIBBBBB', d[i + 8:i + 21])
            if (depth, ctype, il) != (8, 6, 0):
                return None
        if t == b'IDAT':
            idat += d[i + 8:i + 8 + n]
        i += 12 + n
    raw = zlib.decompress(idat)
    bpp, stride = 4, w * 4
    rows, prev = [], bytearray(stride)
    pos = 0
    for _ in range(h):
        ft = raw[pos]
        cur = bytearray(raw[pos + 1:pos + 1 + stride])
        pos += 1 + stride
        if ft == 1:
            for x in range(bpp, stride):
                cur[x] = (cur[x] + cur[x - bpp]) & 255
        elif ft == 2:
            for x in range(stride):
                cur[x] = (cur[x] + prev[x]) & 255
        elif ft == 3:
            for x in range(stride):
                left = cur[x - bpp] if x >= bpp else 0
                cur[x] = (cur[x] + ((left + prev[x]) >> 1)) & 255
        elif ft == 4:
            for x in range(stride):
                a = cur[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                cur[x] = (cur[x] + pr) & 255
        rows.append(cur)
        prev = cur
    return w, h, rows


def pixel_probe(path):
    """Is the image native pixel art (blocky) or a smooth raster?
    adjacent_equal_ratio: share of horizontally adjacent equal pixels on sampled rows.
    native_block_px: smallest integer block (2..8) explaining >=90 % of horizontal colour changes."""
    dec = decode_rgba(path)
    if dec is None:
        return {'available': False}
    w, h, rows = dec
    same = total = 0
    change_cols = {}
    for y in range(0, h, max(1, h // 150)):
        r = rows[y]
        for x in range(1, w):
            total += 1
            if r[x * 4:x * 4 + 4] == r[x * 4 - 4:x * 4]:
                same += 1
            else:
                change_cols[x] = change_cols.get(x, 0) + 1
    block = None  # flat vector-like art has high ratio but is NOT pixel art, so ratio alone never decides
    n_changes = sum(change_cols.values()) or 1
    for b in range(2, 9):
        if sum(c for x, c in change_cols.items() if x % b == 0) / n_changes >= 0.9:
            block = b
            break
    ratio = same / total
    return {'available': True, 'adjacent_equal_ratio': round(ratio, 3), 'native_block_px': block,
            'native_pixel_art': bool(block)}


def scan(root):
    svgs, imgs, glyphs, pseudo = [], [], [], []
    path_data = {}
    for p in source_files(root):
        text = p.read_text(encoding='utf-8')
        f = rel(p, root)
        if p.suffix in ('.html', '.js'):
            for m in re.finditer(r'<svg\b[^>]*>', text):
                tag = m.group(0)
                # a JS template literal may hold the tag in a string; attribute check is on the tag text
                svgs.append({'file': f, 'line': line_of(text, m.start()),
                             'aria_hidden': attr(tag, 'aria-hidden') == 'true',
                             'role': attr(tag, 'role'), 'aria_label': attr(tag, 'aria-label'),
                             'viewBox': attr(tag, 'viewBox'), 'context': snippet(text, max(0, m.start() - 60), 110)})
            for m in re.finditer(r'<img\b[^>]*>', text):
                tag = m.group(0)
                alt = attr(tag, 'alt')
                src = attr(tag, 'src')
                # dynamic parts are concatenated in JS: keep the visible source expression
                imgs.append({'file': f, 'line': line_of(text, m.start()), 'src': src,
                             'class': attr(tag, 'class'), 'alt': alt,
                             'alt_kind': 'missing' if alt is None else ('decorative' if alt == '' else 'named')})
            for m in re.finditer(r'(?<![A-Za-z0-9_])(?:path|d)=["\']?(M[\w .,\-]{6,})', text):
                path_data.setdefault(m.group(1)[:60], set()).add(f)
            for m in re.finditer(r"'(M[0-9 .,a-zA-Z\-]{12,})'", text):
                path_data.setdefault(m.group(1)[:60], set()).add(f)
            for m in re.finditer(r'\b(\w+Icon|cup)\s*=\s*\'(M[^\']+)\'', text):
                path_data.setdefault(m.group(2)[:60], set()).add(f)
        # text glyphs that act as icons
        for ln, line in enumerate(text.split('\n'), 1):
            for ch in set(line):
                cp = ord(ch)
                if ch in NOT_ICON:
                    continue
                if any(a <= cp <= b for a, b in ICON_RANGES) or unicodedata.category(ch) in ('So',):
                    glyphs.append({'file': f, 'line': ln, 'char': ch, 'codepoint': 'U+%04X' % cp,
                                   'name': unicodedata.name(ch, '?'), 'context': line.strip()[:120]})
        if p.suffix == '.css':
            for m in re.finditer(r'([^{}]+)\{[^{}]*content:\s*[\'"]([^\'"]*)[\'"][^{}]*\}', text):
                sel = m.group(1).strip().split('\n')[-1][:160]
                if ':after' in sel or ':before' in sel or '::after' in sel or '::before' in sel:
                    body = m.group(0)
                    kind = ('css-drawn-chevron' if 'border' in body and 'rotate' in body else
                            'background-image' if 'url(' in body else
                            'overlay-gradient' if 'gradient' in body else 'other')
                    pseudo.append({'file': f, 'line': line_of(text, m.start()), 'selector': sel,
                                   'content': m.group(2), 'kind': kind})
    return svgs, imgs, glyphs, pseudo, path_data


CATALOG = [
    # id, accessible name (what the control announces), path prefix (identifies the glyph), role, disposition
    ('ICO-home', 'Dzisiaj', 'M2 11l10-8 10 8', 'nawigacja dolna', 'zostaje; jedno źródło (T02)'),
    ('ICO-activities-shared', 'Aktywności', 'M5 22a3.75 3.75', 'nawigacja dolna (shared/navigation.js)', 'zostaje; wersja wzorcowa do scalenia'),
    ('ICO-activities-flow', 'Aktywności', 'M5 19a4 4 0 1 0 0-8', 'nawigacja dolna (activity-flow, ride-flow)', 'scalić z ICO-activities-shared; inny kształt = zmiana wyglądu (DS04-P0x), nie T02'),
    ('ICO-cup', 'Filary / COMPETE', 'M7 3h10v5c0 3-2 5-5 5S7 11 7 8V3z', 'nawigacja (Filary) i filar COMPETE', 'zostaje; to samo znaczenie w dwóch miejscach do przeglądu (DS00-04)'),
    ('ICO-team', 'Organizacje / COOPERATE', 'M12 9a3 3 0 1 0 0-6', 'nawigacja (Organizacje) i filar COOPERATE', 'zostaje; to samo znaczenie w dwóch miejscach do przeglądu (DS00-04)'),
    ('ICO-account', 'Konto', 'M12 12a4 4 0 1 0 0-8', 'nawigacja dolna', 'zostaje'),
    ('ICO-map', 'Mapa', 'M3 5l6-3 6 3 6-3v17', 'nawigacja dolna', 'zostaje'),
    ('ICO-explore', 'EXPLORE', 'M12 22S5 15 5 9', 'karta filaru', 'zostaje'),
    ('ICO-progress', 'PROGRESS', 'M3 21h18 M4 17v-4h3v4z', 'karta filaru', 'zostaje'),
    ('ICO-play', 'Rozpocznij jazdę', 'M5 2l16 10L5 22z', 'przycisk główny Dzisiaj (obok tekstu)', 'zostaje; ozdobna, tekst niesie znaczenie'),
]

# Manual review of text characters and CSS pseudo-elements (flagged "ręcznie" in the JSON, risk R1 of the card).
MANUAL_GLYPHS = {
    ('e5-10/demo.js', 'U+00D7'): ('separator wymiarów w panelu testera', 'nie ikona', 'zostaje'),
    ('e5-10/index.html', 'U+2190'): ('klawisze w podpowiedzi panelu testera', 'nie ikona (tekst opisuje klawisz)', 'zostaje'),
    ('e5-10/index.html', 'U+2192'): ('klawisze w podpowiedzi panelu testera', 'nie ikona (tekst opisuje klawisz)', 'zostaje'),
    ('e5-10/ride-flow/index.html', 'U+2192'): ('tytuł karty <title>', 'separator w tytule, nie ikona', 'zostaje'),
    ('e5-operations/ops.js', 'U+2192'): ('hierarchia Organizacja → program → wersja', 'znak w tekście ścieżki, tekst niesie znaczenie', 'zostaje; do przeglądu w P05 jeśli czytnik czyta „strzałka w prawo”'),
    ('e5-program-bridge/bridge.js', 'U+2713'): ('znacznik osiągniętego etapu przed liczbą km', 'ikona-znak; znaczenie niesie też klasa done i liczba, ale czytnik odczyta „check mark”', 'zastąpić ikoną z zestawu z aria-hidden (P05, T02)'),
}
MANUAL_PSEUDO = {
    ('e5-10/first.css', '#intro .primary:after'): ('strzałka „dalej” rysowana obramowaniem', 'ozdobna', 'zastąpić ikoną z zestawu (P05)'),
    ('e5-10/shared/components.css', ':where([data-av=app]) .primary:after,:where([data-av=app]) .secondary:after'): ('strzałka rysowana obramowaniem; w aktywnościach „wstecz”', 'ozdobna', 'zastąpić ikoną z zestawu (P05)'),
    ('e5-10/r1-f/today.css', '#dashboard .today-hero:after'): ('gradient przejścia', 'nie ikona', 'poza spisem ikon'),
    ('e5-program-bridge/bridge.css', '.race:after'): ('grafika guide.png jako tło karty', 'ozdobna grafika CSS', 'zostaje; zapis jako użycie guide.png'),
}


def css_images(root):
    out = []
    for p in source_files(root):
        if p.suffix != '.css':
            continue
        t = p.read_text(encoding='utf-8')
        for m in re.finditer(r'url\(([^)]*\.png)[^)]*\)', t):
            out.append({'file': rel(p, root), 'line': line_of(t, m.start()), 'url': m.group(1).strip('\'"')})
    return out


def icon_catalog(root):
    texts = {rel(p, root): p.read_text(encoding='utf-8') for p in source_files(root) if p.suffix in ('.js', '.html')}
    out = []
    for cid, name, prefix, role, disp in CATALOG:
        files = sorted(f for f, t in texts.items() if prefix in t)
        out.append({'id': cid, 'accessible_name': name, 'role': role, 'defined_in': files,
                    'decorative_aria_hidden': True, 'disposition': disp})
    return out


def icon_sizes(root):
    """CSS rules that size svg icons (static, for the 24 px / 48 px target gap, P02)."""
    out = []
    for p in source_files(root):
        if p.suffix != '.css':
            continue
        text = p.read_text(encoding='utf-8')
        for m in re.finditer(r'([^{}]*\bsvg\b[^{}]*)\{([^{}]*)\}', text):
            body = m.group(2)
            if re.search(r'\b(width|height|stroke-width)\s*:', body):
                out.append({'file': rel(p, root), 'line': line_of(text, m.start()),
                            'selector': ' '.join(m.group(1).split())[:140],
                            'declarations': ' '.join(body.split())[:200]})
    return out


def pillar_check(root):
    """image-rendering use anywhere (P04)."""
    hits = []
    for p in source_files(root):
        t = p.read_text(encoding='utf-8')
        for m in re.finditer(r'image-rendering\s*:\s*([\w-]+)', t):
            hits.append({'file': rel(p, root), 'line': line_of(t, m.start()), 'value': m.group(1)})
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('root')
    ap.add_argument('--out')
    ap.add_argument('--check')
    a = ap.parse_args()
    if not (a.out or a.check):
        ap.error('--out and/or --check required')
    root = Path(a.root).resolve()
    svgs, imgs, glyphs, pseudo, path_data = scan(root)
    assets = {}
    for n in BRAND_PNG:
        p = root / ASSET_DIR / (n + '.png')
        info = png_info(p)
        info['pixel_probe'] = pixel_probe(p)
        info['used_by'] = sorted({i['file'] for i in imgs if i['src'] and re.search(r'/' + n + r'\.png', i['src'])})
        info['alt_values'] = sorted({i['alt'] for i in imgs if i['src'] and re.search(r'/' + n + r'\.png', i['src']) and i['alt'] is not None})
        assets[n + '.png'] = info
    bar = [p for p in (root / ASSET_DIR).glob('*.png') if re.match(r'\d{3}-[lpv]\d\.png$', p.name)]
    for g in glyphs:
        k = (g['file'], g['codepoint'])
        g['manual_review'] = (dict(zip(('use', 'icon_status', 'disposition'), MANUAL_GLYPHS[k]), reviewed='ręcznie')
                              if k in MANUAL_GLYPHS else None)
    for q in pseudo:
        k = (q['file'], q['selector'])
        q['manual_review'] = (dict(zip(('use', 'icon_status', 'disposition'), MANUAL_PSEUDO[k]), reviewed='ręcznie')
                              if k in MANUAL_PSEUDO else None)
    cimg = css_images(root)
    for n in BRAND_PNG:
        assets[n + '.png']['used_by_css'] = sorted({c['file'] for c in cimg if c['url'].endswith('/' + n + '.png')})
    dup = {k[:60]: sorted(v) for k, v in path_data.items() if len(v) > 1}
    doc = {
        'schema': 'DS04-T01/inventory.v1',
        'counts': {
            'unreviewed_glyphs_or_pseudo': sum(1 for x in glyphs + pseudo if x['manual_review'] is None),
            'catalog_entries_without_source': 0,
            'svg_sites': len(svgs), 'svg_aria_hidden': sum(s['aria_hidden'] for s in svgs),
            'svg_without_aria_hidden_or_name': sum(1 for s in svgs if not s['aria_hidden'] and not (s['aria_label'] or s['role'])),
            'img_sites': len(imgs),
            'img_named': sum(i['alt_kind'] == 'named' for i in imgs),
            'img_decorative': sum(i['alt_kind'] == 'decorative' for i in imgs),
            'img_missing_alt': sum(i['alt_kind'] == 'missing' for i in imgs),
            'brand_png': len(assets), 'bar_preview_png': len(bar),
            'text_glyph_icons': len(glyphs), 'css_pseudo_icons': len(pseudo),
            'image_rendering_declarations': 0,
        },
        'icon_catalog': icon_catalog(root), 'svg': svgs, 'img': imgs, 'css_images': cimg, 'brand_png': assets,
        'bar_preview_png': {'count': len(bar), 'note': 'NNN-{l,p,v}N.png: bar demo/natural previews used by demo.js/first.js'},
        'text_glyph_icons': sorted(glyphs, key=lambda g: (g['file'], g['line'], g['char'])),
        'css_pseudo_icons': pseudo,
        'svg_path_data_shared_by_files': dup,
        'svg_size_rules': icon_sizes(root),
        'image_rendering': pillar_check(root),
    }
    doc['counts']['catalog_entries_without_source'] = sum(1 for c in doc['icon_catalog'] if not c['defined_in'])
    doc['counts']['image_rendering_declarations'] = len(doc['image_rendering'])
    doc['text_glyph_icons'] = doc['text_glyph_icons']
    text = json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    if a.out:
        Path(a.out).write_text(text, encoding='utf-8', newline='\n')
        print(json.dumps(doc['counts'], indent=1))
        if not a.check:
            return 0
    # --check = accessibility invariants on a fresh scan. The committed JSON is a snapshot of one SHA
    # (line numbers drift when other stages edit markup), so a count difference is only reported, never a failure.
    c = doc['counts']
    errors = []
    if c['svg_without_aria_hidden_or_name']:
        errors.append('%d <svg> without aria-hidden="true" or an accessible name' % c['svg_without_aria_hidden_or_name'])
    if c['img_missing_alt']:
        errors.append('%d <img> without alt attribute' % c['img_missing_alt'])
    for k in ('unreviewed_glyphs_or_pseudo', 'catalog_entries_without_source'):
        if c[k]:
            print('NOTE: %s=%d (add to the curated tables in inventory.py when the owner of the change adds an icon)' % (k, c[k]))
    snap = json.loads(Path(a.check).read_text(encoding='utf-8')).get('counts', {})
    drift = {k: (snap.get(k), v) for k, v in c.items() if snap.get(k) != v}
    if drift:
        print('NOTE: counts differ from committed snapshot (snapshot, new): %s' % json.dumps(drift))
    if errors:
        print('FAIL: ' + '; '.join(errors), file=sys.stderr)
        return 1
    print('PASS: icon accessibility invariants', json.dumps(c))
    return 0


if __name__ == '__main__':
    sys.exit(main())
