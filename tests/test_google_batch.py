import base64,io,json,tempfile,unittest,wave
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
        lines=[{'key':f'part-{i}','response':{'candidates':[{'content':{'parts':[{'inlineData':{'data':base64.b64encode(data).decode(),'mimeType':'audio/wav'}}]}}]}} for i,data in ((1,b'second'),(0,b'first'))]
        payload='\n'.join(json.dumps(x) for x in lines).encode()
        transport=httpx.MockTransport(lambda request:httpx.Response(200,content=payload))
        client=httpx.Client(transport=transport)
        with tempfile.TemporaryDirectory() as tmp,patch('server.google_batch.httpx.Client',return_value=client):
            paths=google_batch.results('secret','files/result',2,Path(tmp))
            self.assertEqual([p.read_bytes() for p in paths],[b'first',b'second'])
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
