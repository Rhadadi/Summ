"""Google Gemini TTS Batch API, using the editor's saved AI Studio key.

The input and output are JSONL files. Google returns complete WAV clips; the
caller converts them to MP3 before making them visible to readers.
"""
from __future__ import annotations
import base64,io,json,re,wave
from pathlib import Path
import httpx,lameenc

BASE='https://generativelanguage.googleapis.com'
MODELS={'gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts'}
VOICES={'Charon','Orus','Iapetus','Rasalgethi'}

def _check(response:httpx.Response):
    if response.is_success:return response
    try:message=response.json().get('error',{}).get('message','')
    except (ValueError,AttributeError):message=''
    if response.status_code in (401,403):raise PermissionError('Google rejected this API key or Batch TTS is not enabled for its paid project.')
    if response.status_code==429:raise OverflowError('Google Batch TTS quota is exhausted. Check your AI Studio rate limits.')
    error='Google Batch TTS returned HTTP '+str(response.status_code)+((': '+message[:180]) if message else '.')
    raise (ValueError if response.status_code<500 else ConnectionError)(error)

def _name(value:str,prefix:str)->str:
    if not isinstance(value,str) or not re.fullmatch(prefix+r'/[A-Za-z0-9_-]+',value):raise ValueError('Google returned an invalid batch or file name.')
    return value

def request_line(index:int,text:str,voice:str)->str:
    request={'contents':[{'role':'user','parts':[{'text':text,'speech_metadata':{'style':'Clear, calm book narration. Read every word, name, and number.'}}]}],
             'generation_config':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'voice':voice}}}}
    return json.dumps({'key':f'part-{index}','request':request},ensure_ascii=False,separators=(',',':'))

def submit(key:str,tracks:list[dict],model:str,voice:str)->str:
    if model not in MODELS or voice not in VOICES:raise ValueError('Choose a supported Google TTS model and voice.')
    payload=('\n'.join(request_line(i,t['text'],voice) for i,t in enumerate(tracks))+'\n').encode()
    headers={'x-goog-api-key':key}
    with httpx.Client(timeout=120) as client:
        start=_check(client.post(BASE+'/upload/v1beta/files',headers={**headers,'X-Goog-Upload-Protocol':'resumable','X-Goog-Upload-Command':'start','X-Goog-Upload-Header-Content-Length':str(len(payload)),'X-Goog-Upload-Header-Content-Type':'application/jsonl'},json={'file':{'display_name':'Inkling narration'}}))
        url=start.headers.get('x-goog-upload-url','')
        if not url.startswith(BASE+'/'):raise ValueError('Google did not return a valid upload URL.')
        uploaded=_check(client.post(url,headers={'X-Goog-Upload-Offset':'0','X-Goog-Upload-Command':'upload, finalize','Content-Type':'application/jsonl'},content=payload)).json()
        file_name=_name(uploaded.get('file',{}).get('name',''),'files')
        result=_check(client.post(BASE+'/v1beta/models/'+model+':batchGenerateContent',headers=headers,json={'batch':{'display_name':'Inkling narration','input_config':{'file_name':file_name}}})).json()
    return _name(result.get('name',''),'batches')

def job(key:str,name:str)->dict:
    with httpx.Client(timeout=60) as client:
        return _check(client.get(BASE+'/v1beta/'+_name(name,'batches'),headers={'x-goog-api-key':key})).json()

def state(job:dict)->str:
    """SUCCEEDED, FAILED, RUNNING… The REST API says BATCH_STATE_SUCCEEDED; the SDKs say JOB_STATE_SUCCEEDED."""
    raw=(job.get('metadata') or {}).get('state') or job.get('state') or ''
    return re.sub(r'^(?:BATCH|JOB)_STATE_','',raw)

def output_file(job:dict)->str:
    """The finished batch's JSONL of audio: in response (REST), metadata.output, or dest (SDK)."""
    return ((job.get('response') or {}).get('responsesFile') or ((job.get('metadata') or {}).get('output') or {}).get('responsesFile')
            or (job.get('dest') or {}).get('fileName') or '')

def cancel(key:str,name:str):
    with httpx.Client(timeout=60) as client:
        _check(client.post(BASE+'/v1beta/'+_name(name,'batches')+':cancel',headers={'x-goog-api-key':key}))

def results(key:str,file_name:str,count:int,folder:Path)->list[Path]:
    """Match output by key, since Batch does not promise input order."""
    folder.mkdir(parents=True,exist_ok=True)
    found={}
    with httpx.Client(timeout=180) as client:
        with client.stream('GET',BASE+'/download/v1beta/'+_name(file_name,'files')+':download',params={'alt':'media'},headers={'x-goog-api-key':key}) as response:
            _check(response)
            for line in response.iter_lines():
                if not line.strip():continue
                item=json.loads(line);match=re.fullmatch(r'part-(\d+)',item.get('key',''))
                if not match or int(match.group(1))>=count:raise ValueError('Google returned an unexpected audio part.')
                if item.get('error'):raise ValueError('Google could not narrate part '+str(int(match.group(1))+1)+'.')
                parts=item.get('response',{}).get('candidates',[{}])[0].get('content',{}).get('parts',[])
                audio=next((p.get('inlineData') or p.get('inline_data') for p in parts if p.get('inlineData') or p.get('inline_data')),None)
                if not audio or not audio.get('data'):raise ValueError('Google returned no audio for part '+str(int(match.group(1))+1)+'.')
                index=int(match.group(1))
                if index in found:raise ValueError('Google returned the same audio part twice.')
                path=folder/f'{index}.wav';path.write_bytes(base64.b64decode(audio['data'],validate=True));found[index]=path
    if len(found)!=count:raise ValueError('Google returned only '+str(len(found))+' of '+str(count)+' audio parts.')
    return [found[i] for i in range(count)]

def wav_to_mp3(data:bytes|Path)->bytes:
    with wave.open(str(data) if isinstance(data,Path) else io.BytesIO(data),'rb') as wav:
        if wav.getsampwidth()!=2 or wav.getnchannels() not in (1,2):raise ValueError('Google returned an unsupported WAV format.')
        encoder=lameenc.Encoder();encoder.set_bit_rate(96);encoder.set_in_sample_rate(wav.getframerate());encoder.set_channels(wav.getnchannels());encoder.set_quality(3)
        output=bytearray()
        while chunk:=wav.readframes(24000):output.extend(encoder.encode(chunk))
        output.extend(encoder.flush())
        return bytes(output)
