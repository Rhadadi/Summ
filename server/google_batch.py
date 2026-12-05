"""Google Gemini TTS, using the editor's saved AI Studio key: the Batch API for a book's audio, and one
ordinary request for a short sample of a voice.

Batch input and output are JSONL files. Google returns complete WAV clips; they are converted to MP3
before readers (or the editor choosing a voice) hear them.
"""
from __future__ import annotations
import base64,io,json,re,wave
from pathlib import Path
import httpx,lameenc
from . import gemini_errors

BASE='https://generativelanguage.googleapis.com'
MODELS={'gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts'}
# Google's 30 prebuilt voices and the one-word style it gives each (ai.google.dev/gemini-api/docs/speech-generation).
VOICE_STYLES={'Zephyr':'Bright','Puck':'Upbeat','Charon':'Informative','Kore':'Firm','Fenrir':'Excitable','Leda':'Youthful','Orus':'Firm','Aoede':'Breezy',
 'Callirrhoe':'Easy-going','Autonoe':'Bright','Enceladus':'Breathy','Iapetus':'Clear','Umbriel':'Easy-going','Algieba':'Smooth','Despina':'Smooth','Erinome':'Clear',
 'Algenib':'Gravelly','Rasalgethi':'Informative','Laomedeia':'Upbeat','Achernar':'Soft','Alnilam':'Firm','Schedar':'Even','Gacrux':'Mature','Pulcherrima':'Forward',
 'Achird':'Friendly','Zubenelgenubi':'Casual','Vindemiatrix':'Gentle','Sadachbia':'Lively','Sadaltager':'Knowledgeable','Sulafat':'Warm'}
VOICES=set(VOICE_STYLES)
# Google's voice library adds voices made for one language and region (fa-ir-techagent-1); a voice designed in the project
# is voice_…. Both go where a prebuilt name goes.
_LIBRARY_VOICE=re.compile(r'[a-z]{2,3}(?:-[a-z0-9]{1,16}){2,4}')
_CUSTOM_VOICE=re.compile(r'voice_[A-Za-z0-9_-]{1,80}')
def valid_voice(voice:str)->bool:
    return voice in VOICES or bool(_LIBRARY_VOICE.fullmatch(voice) or _CUSTOM_VOICE.fullmatch(voice))
# How the voice reads (speech_metadata.style): tone and pace in a few plain words. Google advises describing the delivery,
# not giving instructions, and leaving accent to the choice of voice.
DEFAULT_STYLE='Calm and clear, at a steady pace, like an audiobook narrator.'
# The voice library is listed by full locale; a bare language code finds nothing.
LOCALES={'fa':'fa-IR','en':'en-US','de':'de-DE','fr':'fr-FR','es':'es-ES','tr':'tr-TR','ar':'ar-EG','zh':'zh-CN'}

def _check(response:httpx.Response,what:str='Google Batch TTS'):
    if response.is_success:return response
    try:message=response.json().get('error',{}).get('message','')
    except (ValueError,AttributeError):message=''
    if response.status_code==402:raise OverflowError(gemini_errors.explain(402,response.content)[1])
    if response.status_code in (401,403):raise PermissionError('Google rejected this API key or '+what+' is not enabled for its paid project.')
    if response.status_code==429:raise OverflowError(what+' quota is exhausted. Check your AI Studio rate limits.')
    error=what+' returned HTTP '+str(response.status_code)+((': '+message[:180]) if message else '.')
    raise (ValueError if response.status_code<500 else ConnectionError)(error)

def _name(value:str,prefix:str)->str:
    if not isinstance(value,str) or not re.fullmatch(prefix+r'/[A-Za-z0-9_-]+',value):raise ValueError('Google returned an invalid batch or file name.')
    return value

def _request(text:str,voice:str,style:str=DEFAULT_STYLE)->dict:
    part:dict={'text':text}
    if style:part['speech_metadata']={'style':style}  # an empty style leaves the delivery to the voice
    return {'contents':[{'role':'user','parts':[part]}],'generation_config':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'voice':voice}}}}

def request_line(index:int,text:str,voice:str,style:str=DEFAULT_STYLE)->str:
    return json.dumps({'key':f'part-{index}','request':_request(text,voice,style)},ensure_ascii=False,separators=(',',':'))

def _audio(parts:list)->tuple[bytes,str]|None:
    found=next((p.get('inlineData') or p.get('inline_data') for p in parts if isinstance(p,dict) and (p.get('inlineData') or p.get('inline_data'))),None)
    if not found or not found.get('data'):return None
    return base64.b64decode(found['data'],validate=True),str(found.get('mimeType') or found.get('mime_type') or '')

def _as_wav(data:bytes,mime:str)->bytes:
    """Google sends WAV; raw 16-bit mono PCM (audio/L16;rate=24000) is wrapped in a WAV header so both convert alike."""
    if data.startswith(b'RIFF'):return data
    rate=re.search(r'rate=(\d+)',mime);buffer=io.BytesIO()
    with wave.open(buffer,'wb') as wav:wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(int(rate.group(1)) if rate else 24000);wav.writeframes(data)
    return buffer.getvalue()

def speak(key:str,text:str,model:str,voice:str,style:str=DEFAULT_STYLE)->bytes:
    """One short ordinary request, to hear a voice before choosing it: the same model, voice and reading style as the batch. Returns MP3."""
    if model not in MODELS or not valid_voice(voice):raise ValueError('Choose a supported Google TTS model and voice.')
    with httpx.Client(timeout=90) as client:
        result=_check(client.post(BASE+'/v1beta/models/'+model+':generateContent',headers={'x-goog-api-key':key},json=_request(text,voice,style)),'Google TTS').json()
    parts=((result.get('candidates') or [{}])[0].get('content') or {}).get('parts') or []
    audio=_audio(parts)
    if not audio:raise ValueError('Google returned no audio for this sample.')
    return wav_to_mp3(_as_wav(*audio))

def submit(key:str,tracks:list[dict],model:str,voice:str,style:str=DEFAULT_STYLE)->str:
    if model not in MODELS or not valid_voice(voice):raise ValueError('Choose a supported Google TTS model and voice.')
    payload=('\n'.join(request_line(i,t['text'],voice,style) for i,t in enumerate(tracks))+'\n').encode()
    headers={'x-goog-api-key':key}
    with httpx.Client(timeout=120) as client:
        start=_check(client.post(BASE+'/upload/v1beta/files',headers={**headers,'X-Goog-Upload-Protocol':'resumable','X-Goog-Upload-Command':'start','X-Goog-Upload-Header-Content-Length':str(len(payload)),'X-Goog-Upload-Header-Content-Type':'application/jsonl'},json={'file':{'display_name':'Inkling narration'}}))
        url=start.headers.get('x-goog-upload-url','')
        if not url.startswith(BASE+'/'):raise ValueError('Google did not return a valid upload URL.')
        uploaded=_check(client.post(url,headers={'X-Goog-Upload-Offset':'0','X-Goog-Upload-Command':'upload, finalize','Content-Type':'application/jsonl'},content=payload)).json()
        file_name=_name(uploaded.get('file',{}).get('name',''),'files')
        result=_check(client.post(BASE+'/v1beta/models/'+model+':batchGenerateContent',headers=headers,json={'batch':{'display_name':'Inkling narration','input_config':{'file_name':file_name}}})).json()
    return _name(result.get('name',''),'batches')

def library_voices(key:str,language:str)->list[dict]:
    """Google's voice library for one language (listing is free): each voice's id, name, gender, pitch and Google's description."""
    locale=LOCALES.get(language)
    if not locale:return []
    with httpx.Client(timeout=30) as client:
        data=_check(client.get(BASE+'/v1beta/voices',params={'language_code':locale,'page_size':30},headers={'x-goog-api-key':key}),'Google voice library').json()
    out=[]
    for v in data.get('voices') or []:
        vid=str(v.get('id') or '')
        if not valid_voice(vid) or vid in VOICES:continue
        field=lambda snake,camel,n:str(v.get(snake) or v.get(camel) or '')[:n]
        out.append({'id':vid,'name':field('display_name','displayName',80) or vid,'gender':field('gender','gender',20),'pitch':field('pitch','pitch',20),'description':field('description','description',300)})
    return out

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
                audio=_audio(parts)
                if not audio:raise ValueError('Google returned no audio for part '+str(int(match.group(1))+1)+'.')
                index=int(match.group(1))
                if index in found:raise ValueError('Google returned the same audio part twice.')
                path=folder/f'{index}.wav';path.write_bytes(_as_wav(*audio));found[index]=path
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
