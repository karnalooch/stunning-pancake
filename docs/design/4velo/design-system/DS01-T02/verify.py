"""Run from the prototype output directory with Python and Pillow."""
import json
from pathlib import Path
from PIL import Image, ImageChops
from itertools import product

for engine in ('firefox', 'chromium'):
    data = json.loads(Path(f'results-{engine}.json').read_text())
    assert not data['errors']
    log = data['log']
    samples = [s for s in log if 'dims' in s]
    assert len(samples) == 36
    for w, scale, i in product([320,360,390,430,454,844], [100,200], range(3)):
        s, = [v for v in samples if (v['width'],v['scale'],v['i']) == (w,scale,i)]
        assert s['dims'][0] and len(s['dims']) == 7
        assert all(min(a,b)>=48 and fit for a,b,fit in s['dims'][1:])
        with Image.open(f'natural-{engine}-{w}-{scale}-{i}.png') as natural:
            natural.verify()
        a,b = [Image.open(f'normalized-{engine}-{w}-{scale}-{k}.png').convert('RGB') for k in (0,i)]
        assert a.size == b.size == (int(s['box']['width']),int(s['box']['height']))
        assert ImageChops.difference(a,b).getbbox() is None
    for i, scale in product(range(3),[100,200]):
        rows = [s for s in log if s.get('i')==i and s.get('scale')==scale]
        keys = [s for s in rows if 'focus' in s and 'next' in s]
        assert [s['name'] for s in keys] == ['Dzisiaj','Aktywności','Filary','Organizacje','Konto','Mapa','Mapa','Dzisiaj']
        assert all(s['focus'][0]=='H1' and s['next'][0]=='BUTTON' for s in keys)
        assert [s['returned'] for s in rows if 'returned' in s] == [['H1',['Gotowy na jazdę?','Klasyfikacja OPEN','Wspólny cel'][i]]]
        assert [s['mapFocus'] for s in rows if 'mapFocus' in s] == [[True,'rgb(23, 76, 115)','solid','3px','-3px']]*2
    print(engine, 'PASS 36 layouts, 24 pixel pairs, 48 activations, 12 outlines, 6 returns')
