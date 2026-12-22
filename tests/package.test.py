import zipfile,json,re,struct,sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
z=zipfile.ZipFile(root / "dist/Mueen-Development.zip"); names=set(z.namelist())
ok=True
def check(label,cond,extra=""):
    global ok; ok&=bool(cond); print(f"  {'PASS' if cond else 'FAIL'}  {label}{('  ('+extra+')') if extra else ''}")
print("== public development package checks")
check("manifest.json is at the zip root (required by the Chrome Web Store)","manifest.json" in names)
m=json.loads(z.read("manifest.json")); loc={l:json.loads(z.read(f"_locales/{l}/messages.json")) for l in ("ar","en")}
check("manifest_version 3 and source version match",m["manifest_version"]==3 and m["version"]==json.loads((root/"mueen/manifest.json").read_text())["version"],m["version"])
msgs=set(re.findall(r"__MSG_(\w+)__",json.dumps(m)))
check("every __MSG_ key exists in both languages",all(k in loc["ar"] and k in loc["en"] for k in msgs),f"{len(msgs)} keys")
check("names ≤ 75 chars, description ≤ 132 chars (both languages)",all(len(loc[l]["extName"]["message"])<=75 and len(loc[l]["extDescription"]["message"])<=132 for l in loc),
      " / ".join(f'{l}:{len(loc[l]["extName"]["message"])},{len(loc[l]["extDescription"]["message"])}' for l in loc))
check("at most 4 commands with suggested keys",sum(1 for c in m["commands"].values() if "suggested_key" in c)<=4,str(sum(1 for c in m["commands"].values() if "suggested_key" in c)))
paths=[m["action"]["default_popup"].split("?")[0],m["background"]["service_worker"],m["side_panel"]["default_path"].split("?")[0],*m["icons"].values(),*m["action"]["default_icon"].values(),
       *[j for c in m["content_scripts"] for j in c["js"]+c["css"]]]
check("every file named in manifest.json exists",all(p in names for p in paths),", ".join(p for p in paths if p not in names))
wr=[r for e in m["web_accessible_resources"] for r in e["resources"]]
check("web_accessible_resources patterns match real files",all(any(n.startswith(r.rstrip("*")) for n in names) for r in wr))
def png_size(b): return struct.unpack(">II",b[16:24])
check("icon files have the right pixel sizes",all(png_size(z.read(p))==(int(s),int(s)) for s,p in m["icons"].items()),str({s:png_size(z.read(p)) for s,p in m["icons"].items()}))
# All dynamically selected toolbar icon theme variants must exist at their declared sizes.
variants = [f"assets/icons/{folder}icon{size}.png" for folder in ("", "yan-light/", "classic/", "telegram/") for size in (16,20,24,32,40,48,64,128)]
check("all 32 themed toolbar icon resources exist and have correct dimensions", all(p in names and png_size(z.read(p)) == (int(re.search(r"icon(\d+)\.png$",p)[1]),)*2 for p in variants))
# html: every local src/href exists
missing=[]
for h in [n for n in names if n.endswith(".html")]:
    base=h.rsplit("/",1)[0] if "/" in h else ""
    for ref in re.findall(r'(?:src|href)="([^"#?]+)"',z.read(h).decode("utf8")):
        if re.match(r"(https?:|data:|mailto:)",ref): continue
        import posixpath; p=posixpath.normpath(posixpath.join(base,ref))
        if p not in names: missing.append(f"{h} -> {ref}")
check("every <script src>/<link href> in the HTML pages exists",not missing,"; ".join(missing[:4]))
# code: string paths into assets/, mushaf/data
codefiles=[n for n in names if n.endswith((".js",".html",".css"))]
refs=set()
for n in codefiles:
    t=z.read(n).decode("utf8","ignore")
    for r in re.findall(r"""["'(]((?:\.\./)?(?:assets|mushaf/data|audio)/[A-Za-z0-9_./-]+\.(?:png|webp|ttf|json|gz|wav|txt|html|js))["')]""",t): refs.add((n,r.replace("../","")))
dangling=sorted({r for _,r in refs if r not in names})
check("every asset path mentioned in the code exists in the package",not dangling,", ".join(dangling[:6]) or f"{len({r for _,r in refs})} paths checked")
check("no dev-only folders shipped",not any(re.match(r"(tools|tests|dist|node_modules|preview-fonts)/",n) for n in names))
check("Arabic is the default locale",m.get("default_locale")=="ar")
index=json.loads(z.read("mushaf/data/index.json"))
check("optional unlicensed annotation is absent and disabled","mushaf/data/tajweed.json" not in names and not index.get("tajweedHash"))
check("archive contains no corrupt members",z.testzip() is None)
check("all archive files match the checked-out source",all(z.read(n)==(root/"mueen"/n).read_bytes() for n in names))
big=sorted(((z.getinfo(n).file_size,n) for n in names),reverse=True)[:3]
print("  info  largest files:",", ".join(f"{n} {s//1024}KB" for s,n in big),"| total files",len(names),"| zip",sum(i.compress_size for i in z.infolist())//1024,"KB")
sys.exit(0 if ok else 1)
