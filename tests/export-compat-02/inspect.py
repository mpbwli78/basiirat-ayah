import json,struct,subprocess,sys
from pathlib import Path
def boxes(p):
    b=Path(p).read_bytes()
    pos=0
    out=[]
    while pos<len(b):
        n,t=struct.unpack_from('>I4s',b,pos)
        if n==1: n=struct.unpack_from('>Q',b,pos+8)[0]
        if n==0: n=len(b)-pos
        assert n>=8 and pos+n<=len(b)
        out.append(t); pos+=n
    return out
def probe(p):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-show_packets','-show_data_hash','sha256','-show_entries','stream=index,codec_name,width,height,duration:format=duration:packet=stream_index,pts,dts,data_hash','-of','json',p]))
def validate(p,minimum=0):
    b=boxes(p)
    assert b.count(b'moov')==1 and b'moof' not in b and b.index(b'moov')<b.index(b'mdat'),b
    d=probe(p)
    assert {x['codec_name'] for x in d['streams']}=={'h264','aac'},d['streams']
    duration=float(d['format']['duration'])
    assert duration>=minimum and all(abs(float(s['duration'])-duration)<1.5 for s in d['streams']),d['streams']
    for i in [0,1]:
        packets=[x for x in d['packets'] if x['stream_index']==i]
        assert len(packets)>0 and all(int(a['dts'])<int(b['dts']) for a,b in zip(packets,packets[1:]))
    return d
src,dst,*browser=sys.argv[1:]
assert boxes(src).count(b'moof')>1
a=probe(src);b=validate(dst,8.5)
assert abs(float(a['format']['duration'])-float(b['format']['duration']))<.1
for i in [0,1]:
    def packets(d): return [(x['pts'],x['dts'],x['data_hash']) for x in d['packets'] if x['stream_index']==i]
    assert packets(a)==packets(b),i
print('PASS >8.5s flat MP4; identical encoded packets, PTS and DTS')
for p in browser:
    d=validate(p,4.0)
    assert any(x.get('width')==1080 and x.get('height')==1920 for x in d['streams'])
    print('PASS actual browser output',p,d['format']['duration'])
