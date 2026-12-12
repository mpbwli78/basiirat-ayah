import pathlib, subprocess, tempfile, urllib.request, json, hashlib
scenes = [["clouds",10614793],["rain",27378397],["sea",35511195],["mountains",5667492],["forest",35765815],["sunrise",10780498]]
out = pathlib.Path("assets/nature")
out.mkdir(parents=True, exist_ok=True)
results = []
with tempfile.TemporaryDirectory() as tmp:
    for name, id in scenes:
        url = f"https://images.pexels.com/photos/{id}/pexels-photo-{id}.jpeg?auto=compress&cs=tinysrgb&w=1600"
        req = urllib.request.Request(url, headers={"User-Agent":"Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=25) as res:
            assert res.status == 200 and res.headers.get_content_type().startswith("image/"), url
            data = res.read(12000001)
        assert 10000 < len(data) <= 12000000, (name,len(data))
        src = pathlib.Path(tmp) / (name+".jpg")
        src.write_bytes(data)
        dest = out / (name+".webp")
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(src),"-vf","scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,eq=saturation=0.93:brightness=-0.025","-frames:v","1","-c:v","libwebp","-quality","83",str(dest)],check=True)
        assert dest.stat().st_size>10000
        results.append({"scene":name,"source":url,"sha256":hashlib.sha256(dest.read_bytes()).hexdigest(),"bytes":dest.stat().st_size})
        print(name,dest.stat().st_size,flush=True)
(out/"manifest.json").write_text(json.dumps(results,indent=2)+"\n")
