"""Check Tajweed contrast AND perceptual separation from the uncolored Quran ink."""
from pathlib import Path
import re, sys, math
from zipfile import ZipFile

root = Path(__file__).resolve().parent.parent
css = (root / 'mueen/mushaf/index.html').read_text()
def block(source, selector):
    return next(m.group(1) for m in re.finditer(re.escape(selector)+r'\s*\{([^}]+)\}',source) if '--rule-madd' in m.group(1))
def palette(source, selector):
    return dict(re.findall(r'--rule-([\w-]+):\s*#([0-9a-fA-F]{6})', block(source,selector)))
def rgb(hex):
    return tuple(int(hex[i:i+2],16)/255 for i in (0,2,4))
def mix(bg, fg, alpha):
    return tuple(b*(1-alpha)+f*alpha for b,f in zip(bg,fg))
def linear(rgb):
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)
def lum(rgb):
    return sum(c*v for c,v in zip((.2126,.7152,.0722),linear(rgb)))
def contrast(a,b):
    a,b=sorted([lum(a),lum(b)])
    return (b+.05)/(a+.05)
def lab(rgb):
    r,g,b=linear(rgb)
    L= (.4122214708*r+.5363325363*g+.0514459929*b)**(1/3)
    M= (.2119034982*r+.6806995451*g+.1073969566*b)**(1/3)
    S= (.0883024619*r+.2817188376*g+.6299787005*b)**(1/3)
    return (.2104542553*L+.7936177850*M-.0040720468*S,
            1.9779984951*L-2.4285922050*M+.4505937099*S,
            .0259040371*L+.7827717662*M-.8086757660*S)
def distance(a,b):
    return math.dist(lab(a),lab(b))
def chroma(rgb):
    _,a,b=lab(rgb); return math.hypot(a,b)
dark=palette(css,'html')
light=palette(css,'html[data-theme="light"]')
paper=palette(css,'html[data-style="telegram"]')
previous=None
if len(sys.argv)>1:
    with ZipFile(sys.argv[1]) as z:
        previous=z.read('mushaf/index.html').decode()
    assert dark==palette(previous,'html'), 'Dark palette changed'
assert len(dark)==len(light)==len(paper)==7
for name,selector,colors,bg,accent,ink,glaze in [
    ('Layan light','html[data-theme="light"]',light,'f8fafb','20272e','1f2933',.025),
    ('Telegram paper','html[data-style="telegram"]',paper,'eddbb6','653d19','332318',0),
]:
    props=dict(re.findall(r'(--[\w-]+):\s*([^;]+);',block(css,selector)))
    value=lambda k:props['--reader-'+k].strip()
    hp=rgb(value('highlight-pigment')[1:]); wp=rgb(value('word-pigment')[1:])
    pct=lambda k:float(value(k+'-wash').rstrip('%'))/100
    base=mix(rgb(bg),rgb(accent),glaze)
    active=mix(base,hp,pct('verse'))
    bgs={'reading':base,'selected verse':active,'spoken word':mix(active,wp,pct('word')),'held word':mix(active,wp,pct('held-word')),'hover':mix(base,hp,pct('hover'))}
    print(name)
    for state,surface in bgs.items():
        minimum=min(contrast(rgb(c),surface) for c in colors.values())
        assert minimum>=4.5,(name,state,minimum)
        print(f'  PASS {state}: min {minimum:.2f}:1')
    # Compare chromatic distinction as well as foreground/background luminance.
    # OKLab units are an engineering heuristic here, not an accessibility standard.
    for k,c in colors.items():
        dist=distance(rgb(c),rgb(ink))
        assert dist>=.17,(name,k,dist)
        if previous:
            old=palette(previous,selector)[k]
            assert chroma(rgb(c))>chroma(rgb(old)),(name,k,'lost chroma')
            assert dist>distance(rgb(old),rgb(ink)),(name,k,'less distinct from ink')
            print(f'  PASS {k}: OKLab chroma {chroma(rgb(old)):.3f} -> {chroma(rgb(c)):.3f}, ink distance {distance(rgb(old),rgb(ink)):.3f} -> {dist:.3f}')
        else:
            print(f'  PASS {k}: OKLab ink distance {dist:.3f}')
    print(f'  Minimum relative ink separation: {min(distance(rgb(c),rgb(ink)) for c in colors.values()):.3f}')
print('PASS 70 contrast cases and 14 ink-separation cases; dark palette unchanged' if previous else 'PASS 70 contrast cases and 14 ink-separation cases')
