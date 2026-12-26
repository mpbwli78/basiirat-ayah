"""Compare actual compressed video frames with the downloaded preview and inspect audio timing."""
import subprocess, json, re, os
video='/tmp/cover-output.video'
png='/tmp/cover-preview.png'
def raw(path,ts=None):
    cmd=['ffmpeg','-v','error','-i',path]
    if ts is not None: cmd+=['-ss',str(ts)]
    return subprocess.check_output(cmd+['-vf','scale=108:192','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-'])
cover=raw(png)
assert len(cover)==108*192*3
def error(ts):
    frame=raw(video,ts)
    assert len(frame)==len(cover),ts
    return round(sum(abs(a-b) for a,b in zip(cover,frame))/len(cover),3)
early=[error(t) for t in [0,.35,.7,.95]]
later=error(1.5)
print('Preview-frame mean RGB differences:',early,'after cover:',later)
assert max(early)<8,early
assert later>max(early)+8,(early,later)
info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height:format=format_name,duration','-of','json',video]))
print(json.dumps(info))
streams=info['streams'];assert any(s['codec_type']=='video' and s['width']==1080 and s['height']==1920 for s in streams)
assert any(s['codec_type']=='audio' for s in streams)
if os.getenv('STRICT_MP4')=='1':
    assert 'mp4' in info['format']['format_name'].split(',')
    assert any(s['codec_name']=='h264' for s in streams)
    assert any(s['codec_name']=='aac' for s in streams)
else:
    assert set(info['format']['format_name'].split(','))&{'mp4','webm'}
result=subprocess.run(['ffmpeg','-hide_banner','-i',video,'-af','silencedetect=noise=-40dB:d=0.15','-vn','-f','null','-'],capture_output=True,text=True,check=True)
silence_ends=[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',result.stderr)]
silence_starts=[float(x) for x in re.findall(r'silence_start: ([0-9.]+)',result.stderr)]
print('Technical tone timing',silence_starts,silence_ends)
assert silence_ends and .85<=silence_ends[0]<=1.6,silence_ends
assert len(silence_starts)>=2 and abs(silence_starts[1]-silence_ends[0]-2)<.25,(silence_starts,silence_ends)
print('PASS actual exported initial frames match PNG for at least 0.95 s; complete 2-second test audio follows; 1080x1920 video and audio streams')
