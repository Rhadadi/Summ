import base64,io,json,re,tempfile,unittest,wave
from pathlib import Path
from unittest.mock import patch
import httpx
from server import google_batch

class GoogleBatchTests(unittest.TestCase):
    def test_submit_uploads_jsonl_and_starts_v1beta_batch(self):
        calls=[]
        def handle(request):
            calls.append(request)
            if request.url.path=='/upload/v1beta/files':return httpx.Response(200,headers={'x-goog-upload-url':google_batch.BASE+'/upload/finish'})
            if request.url.path=='/upload/finish':return httpx.Response(200,json={'file':{'name':'files/input1'}})
            return httpx.Response(200,json={'name':'batches/job1'})
        client=httpx.Client(transport=httpx.MockTransport(handle))
        with patch('server.google_batch.httpx.Client',return_value=client):
            name=google_batch.submit('secret',[{'text':'سلام دنیا'}],'gemini-3.8-flash-tts','Charon')
        self.assertEqual(name,'batches/job1')
        self.assertEqual([r.url.path for r in calls],['/upload/v1beta/files','/upload/finish','/v1beta/models/gemini-3.8-flash-tts:batchGenerateContent'])
        self.assertEqual(json.loads(calls[1].content)['key'],'part-0')
        self.assertEqual(json.loads(calls[2].content)['batch']['input_config']['file_name'],'files/input1')
    def test_request_preserves_persian_and_uses_audio_config(self):
        text='نام محمد در کتیبهٔ سال ۷۱ هجری آمده است.'
        line=json.loads(google_batch.request_line(2,text,'Charon'))
        self.assertEqual(line['key'],'part-2')
        self.assertEqual(line['request']['contents'][0]['parts'][0]['text'],text)
        self.assertEqual(line['request']['generation_config']['responseModalities'],['AUDIO'])
        self.assertEqual(line['request']['generation_config']['speechConfig']['voiceConfig']['voice'],'Charon')
    def test_results_follow_keys_not_completion_order(self):
        lines=[{'key':f'part-{i}','response':{'candidates':[{'content':{'parts':[{'inlineData':{'data':base64.b64encode(data).decode(),'mimeType':'audio/wav'}}]}}]}} for i,data in ((1,b'RIFFsecond'),(0,b'RIFFfirst'))]
        payload='\n'.join(json.dumps(x) for x in lines).encode()
        transport=httpx.MockTransport(lambda request:httpx.Response(200,content=payload))
        client=httpx.Client(transport=transport)
        with tempfile.TemporaryDirectory() as tmp,patch('server.google_batch.httpx.Client',return_value=client):
            paths=google_batch.results('secret','files/result',2,Path(tmp))
            self.assertEqual([p.read_bytes() for p in paths],[b'RIFFfirst',b'RIFFsecond'])
        with self.assertRaises(ValueError):google_batch._name('../outside','files')
    def test_wav_conversion_reads_frames_and_does_not_encode_metadata(self):
        buffer=io.BytesIO()
        with wave.open(buffer,'wb') as wav:
            wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(24000);wav.writeframes(b'\0\0'*24000)
        mp3=google_batch.wav_to_mp3(buffer.getvalue())
        self.assertGreater(len(mp3),100)
    def test_state_and_output_read_rest_and_sdk_shapes(self):
        rest={'name':'batches/a','done':True,'metadata':{'state':'BATCH_STATE_SUCCEEDED','output':{'responsesFile':'files/r1'}},'response':{'responsesFile':'files/r1'}}
        self.assertEqual((google_batch.state(rest),google_batch.output_file(rest)),('SUCCEEDED','files/r1'))
        self.assertEqual(google_batch.output_file({'metadata':{'output':{'responsesFile':'files/r2'}}}),'files/r2')
        sdk={'state':'JOB_STATE_FAILED','dest':{'fileName':'files/r3'}}
        self.assertEqual((google_batch.state(sdk),google_batch.output_file(sdk)),('FAILED','files/r3'))
        self.assertEqual((google_batch.state({}),google_batch.output_file({})),('',''))
    def test_speak_reads_a_sample_in_one_request_and_returns_mp3(self):
        def wav_bytes(seconds=1):
            buffer=io.BytesIO()
            with wave.open(buffer,'wb') as wav:wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(24000);wav.writeframes(b'\0\0'*24000*seconds)
            return buffer.getvalue()
        for data,mime in ((wav_bytes(),'audio/wav'),(b'\0\0'*24000,'audio/L16;codec=pcm;rate=24000')):
            calls=[]
            def handle(request):
                calls.append(request)
                return httpx.Response(200,json={'candidates':[{'content':{'parts':[{'inlineData':{'mimeType':mime,'data':base64.b64encode(data).decode()}}]}}]})
            with patch('server.google_batch.httpx.Client',return_value=httpx.Client(transport=httpx.MockTransport(handle))):
                mp3=google_batch.speak('secret','سلام','gemini-3.8-flash-tts','Sulafat')
            self.assertGreater(len(mp3),100)
            self.assertEqual(calls[0].url.path,'/v1beta/models/gemini-3.8-flash-tts:generateContent')
            self.assertEqual(calls[0].headers['x-goog-api-key'],'secret')
            sent=json.loads(calls[0].content)
            self.assertEqual(sent['generation_config']['speechConfig']['voiceConfig']['voice'],'Sulafat')
            self.assertEqual(sent['contents'][0]['parts'][0]['text'],'سلام')
        with self.assertRaises(ValueError):google_batch.speak('secret','x','gemini-3.8-flash-tts','Nobody')
        empty=httpx.Client(transport=httpx.MockTransport(lambda r:httpx.Response(200,json={'candidates':[{'content':{'parts':[{'text':'no'}]}}]})))
        with patch('server.google_batch.httpx.Client',return_value=empty),self.assertRaises(ValueError):google_batch.speak('secret','x','gemini-3.8-flash-tts','Charon')
        refused=httpx.Client(transport=httpx.MockTransport(lambda r:httpx.Response(403,json={'error':{'message':'denied'}})))
        with patch('server.google_batch.httpx.Client',return_value=refused),self.assertRaises(PermissionError):google_batch.speak('secret','x','gemini-3.8-flash-tts','Charon')
    def test_all_thirty_google_voices_are_offered(self):
        self.assertEqual(len(google_batch.VOICES),30)
        self.assertTrue({'Charon','Orus','Iapetus','Rasalgethi','Sulafat','Achernar'}<=google_batch.VOICES)
    def test_the_page_offers_the_same_voices_as_the_server(self):
        source=(Path(__file__).resolve().parent.parent/'src'/'audio-form.ts').read_text()
        block=re.search(r'GOOGLE_VOICES[^=]*=\[(.*?)\];',source,re.S).group(1)
        self.assertEqual(dict(re.findall(r"\['(\w+)','([\w-]+)'\]",block)),google_batch.VOICE_STYLES)
