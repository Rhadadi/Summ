import json,unittest
from pathlib import Path
from server.inline import strip_inline
class InlineTests(unittest.TestCase):
    def test_shared_fixtures_strip_the_same_way_as_the_page(self):
        cases=json.loads((Path(__file__).parent/'fixtures'/'inline.json').read_text(encoding='utf-8'))['cases']
        self.assertGreater(len(cases),10)
        for c in cases:self.assertEqual(strip_inline(c['in']),c['plain'],c['in'])
    def test_html_draws_the_same_spans_as_the_page(self):
        from html.parser import HTMLParser
        from server.inline import inline_html
        def merged(spans):
            out=[]
            for s in spans:
                s={k:v for k,v in s.items() if v}
                if out and {k for k in out[-1] if k!='text'}=={k for k in s if k!='text'}:out[-1]['text']+=s['text']
                else:out.append(s)
            return out
        class Spans(HTMLParser):
            def __init__(self):super().__init__(convert_charrefs=True);self.on={'b':0,'i':0};self.spans=[]
            def handle_starttag(self,tag,attrs):self.on[tag]+=1
            def handle_endtag(self,tag):self.on[tag]-=1
            def handle_data(self,data):self.spans.append({'text':data,**{k:True for k,n in self.on.items() if n}})
        for c in json.loads((Path(__file__).parent/'fixtures'/'inline.json').read_text(encoding='utf-8'))['cases']:
            page=Spans();page.feed(inline_html(c['in']));page.close()
            self.assertEqual(merged(page.spans),merged(c['spans']),c['in'])
        self.assertEqual(inline_html('a <b> & "q" **c**'),'a &lt;b&gt; &amp; "q" <b>c</b>')
        self.assertEqual(inline_html('نوشتهٔ ساده'),'نوشتهٔ ساده')
    def test_text_without_markers_is_untouched(self):
        for s in ('Plain, with (parens) and a - dash.','نوشتهٔ ساده و بدون نشانه','C:\\temp'):self.assertEqual(strip_inline(s),s)
    def test_narration_text_never_contains_a_marker(self):
        from server import library
        doc={'title':{'fa':'ک'},'originalLanguage':'fa','chapters':[{'id':'c1','title':{'fa':'فصل یک'},'group':'main'}],'versions':[{'language':'fa','type':'standard','label':'x','overview':{'paragraphs':[{'text':'مقدمه **مهم** است'}],'takeaways':[]},'chapters':{'c1':{'paragraphs':[{'heading':'سرتیتر','text':'این **پررنگ** و *مورب* است.'}]}}}]}
        tracks=library.narration_tracks(doc,'fa',None)
        self.assertTrue(tracks)
        for t in tracks:self.assertNotIn('*',t['text'])
        self.assertIn('این پررنگ و مورب است.',tracks[1]['text'])
    def test_blurb_and_email_excerpts_are_plain(self):
        from server import library,mailing
        d={'versions':[{'language':'fa','type':'s','overview':{'paragraphs':[{'text':'یک **کتاب** مهم'}],'takeaways':[{'text':'*ایده* اول'}]}}],'info':{}}
        self.assertEqual(library._blurb(d),'یک کتاب مهم')
        self.assertEqual(mailing._blurb_for(d,'fa',''),'یک کتاب مهم')
        self.assertEqual(mailing._takeaways(d,'fa'),['ایده اول'])
if __name__=='__main__':unittest.main()
