#!/usr/bin/env python3
"""Build a public development preview and extension package from mueen/.
The omitted optional annotation dataset is not a licensed release input.
"""
import json, re, os, base64, zipfile, sys
from pathlib import Path
BASE=str(Path(__file__).resolve().parent.parent)
ROOT=BASE+"/mueen"; T=BASE+"/tools"; OUT=BASE+"/dist"
rd=lambda p: open(p,encoding="utf8").read()
mime=json.load(open(T+"/mime.json")); parts=json.load(open(T+"/shells/card-parts.json"))
manifest=json.load(open(ROOT+"/manifest.json"))
MOCK='<script>parent.installAzkarMock(window, "%s")</script>'

def inline_doc(surface):
    html=rd(f"{ROOT}/{surface}/index.html")
    html=re.sub(r'<script src="(page-\d+\.js)"></script>',lambda m:"<script>"+rd(f"{ROOT}/{surface}/{m.group(1)}")+"</script>",html)
    html,n=re.subn(r"(<body[^>]*>)",lambda m:m.group(1)+MOCK%surface,html,count=1); assert n==1
    return html

def card_doc():
    C=parts["card"]; css=rd(ROOT+"/content/index.css"); js=rd(ROOT+"/content/index.js")
    styles=list(re.finditer(r"<style[^>]*>.*?</style>",C,re.S)); assert len(styles)==3
    scripts=list(re.finditer(r"<script[^>]*>.*?</script>",C,re.S)); assert len(scripts)==22
    repl={}
    repl[styles[0].span()]="<style>"+css+"</style>\n<style>"+parts["mock_css"]+"</style>"
    repl[styles[1].span()]=""; repl[styles[2].span()]=""
    repl[scripts[0].span()]=""
    repl[scripts[2].span()]="<script>"+js+"</script>"
    for i in range(3,21): repl[scripts[i].span()]=""
    out=[];pos=0
    for (a,b),t in sorted(repl.items()): out.append(C[pos:a]); out.append(t); pos=b
    out.append(C[pos:]); return "".join(out)

def assets():
    out={}
    for top in ("assets","mushaf/data"):
        base=f"{ROOT}/{top}"
        for d,_,fs in os.walk(base):
            for f in sorted(fs):
                p=os.path.join(d,f); key=os.path.relpath(p,ROOT).replace(os.sep,"/")
                if re.search(r"assets/licenses/(OFL-|content-notices)",key): continue
                m=mime[f.rsplit(".",1)[-1]]
                out[key]=f"data:{m},"+base64.b64encode(open(p,"rb").read()).decode()
    for p in sorted(Path(T, "preview-fonts").glob("*.ttf")):
        out[f"preview-fonts/{p.name}"] = "data:font/ttf;base64," + base64.b64encode(p.read_bytes()).decode()
    return dict(sorted(out.items()))

def resolve_msgs(obj):
    ar=json.load(open(ROOT+"/_locales/ar/messages.json",encoding="utf8"))
    def r(v):
        if isinstance(v,str): return re.sub(r"__MSG_(\w+)__",lambda m:ar[m.group(1)]["message"],v)
        if isinstance(v,dict): return {k:r(x) for k,x in v.items()}
        return v
    return r(obj)

def extension_obj():
    lic=ROOT+"/assets/licenses"
    return {"assets":assets(),"popup":inline_doc("popup"),"card":card_doc(),"mushaf":inline_doc("mushaf"),"welcome":inline_doc("welcome"),
            "version":str(int(manifest["version"].split(".")[0])),"commands":resolve_msgs(manifest.get("commands",{})),
            "contentNotice":rd(lic+"/content-notices.txt"),
            "fontNotices":{f:rd(f"{lic}/{f}") for f in sorted(os.listdir(lic)) if f.startswith("OFL-")}}

def js_literal(obj):
    s=json.dumps(obj,ensure_ascii=False,separators=(",",":"))
    return s.replace("</","<\\/").replace("<!--","\\u003c!--")

def build_preview():
    tmpl=rd(T+"/preview-template.html")
    feat=rd(ROOT+"/features-service.js").rstrip("\n")
    html=tmpl.replace("@@EXTENSION_LINE@@","const extension = "+js_literal(extension_obj())+";").replace("@@FEATURES@@",feat,1)
    os.makedirs(OUT,exist_ok=True); open(OUT+"/Mueen-V2.html","w",encoding="utf8").write(html)
    return len(html)

EXCLUDE=re.compile(r"(^|/)(\.DS_Store|__MACOSX|node_modules|tests|tools|dist|\.git)(/|$)|\.map$")
def build_zip(preview_fonts=False):
    os.makedirs(OUT,exist_ok=True); zp=OUT+"/Mueen-Development.zip"
    files=[]
    for d,dirs,fs in os.walk(ROOT):
        dirs.sort()
        for f in sorted(fs):
            rel=os.path.relpath(os.path.join(d,f),ROOT).replace(os.sep,"/")
            if EXCLUDE.search(rel): continue
            if rel.startswith("preview-fonts/") and not preview_fonts: continue
            files.append(rel)
    with zipfile.ZipFile(zp,"w",zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for rel in files:
            zi=zipfile.ZipInfo(rel,date_time=(2026,12,19,0,0,0)); zi.compress_type=zipfile.ZIP_DEFLATED; zi.external_attr=0o644<<16
            z.writestr(zi,open(f"{ROOT}/{rel}","rb").read())
    return len(files),os.path.getsize(zp)

if __name__=="__main__":
    metadata = json.loads(Path(ROOT, "mushaf/data/index.json").read_text(encoding="utf-8"))
    if metadata.get("tajweedHash") or Path(ROOT, "mushaf/data/tajweed.json").exists():
        sys.exit("Public build stopped: optional annotation table requires separate provenance and release authorization.")
    n=build_preview(); print("preview html chars:",n)
    print("zip files/bytes:",build_zip())
