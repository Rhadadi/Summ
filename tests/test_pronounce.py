import unittest
from server import pronounce
class PronounceTests(unittest.TestCase):
    def setUp(self):
        self.fixes=pronounce.clean([{'word':'اروتیک','say':'اِروتیک'},{'word':'سامین','say':'سامین!'},{'word':'سامین نصرت','say':'ثَمین نُصرت'},
                                    {'word':'Nosrat','say':'نُصرت'},{'word':' روم ','say':'رُم'},{'word':'كتاب','say':'کِتاب'}])
    def test_whole_words_only_with_joined_endings_and_vowel_marks_kept(self):
        say=lambda t:pronounce.apply(t,self.fixes)
        self.assertEqual(say('ادبیات اروتیک.'),'ادبیات اِروتیک.')
        self.assertEqual(say('اروتیک‌ترین متن'),'اِروتیک‌ترین متن')  # an ending after a zero-width joiner stays
        self.assertEqual(say('اروتیکِ ناب'),'اِروتیکِ ناب')  # so does a vowel mark
        self.assertEqual(say('اروتیکی و ضداروتیک'),'اروتیکی و ضداروتیک')  # other words are left alone
        self.assertEqual(say('می‌روم به روم'),'می‌روم به رُم')  # not after a joiner
    def test_longer_entries_win_and_spellings_match(self):
        say=lambda t:pronounce.apply(t,self.fixes)
        self.assertEqual(say('سامین نصرت و سامین'),'ثَمین نُصرت و سامین!')
        self.assertEqual(say('NOSRAT nosrat'),'نُصرت نُصرت')
        self.assertEqual(say('کتاب و كتاب'),'کِتاب و کِتاب')  # Persian and Arabic kaf
        self.assertEqual(say('سامین\n\nنصرت'),'سامین!\n\nنصرت')  # never across paragraphs
    def test_clean_trims_dedupes_and_drops_no_ops(self):
        got=pronounce.clean([{'word':' a  b ','say':' x '},{'word':'A B','say':'y'},{'word':'same','say':'same'},{'word':'…','say':'z'},{'word':'','say':'q'}])
        self.assertEqual(got,[{'word':'A B','say':'y'}])
        with self.assertRaises(ValueError):pronounce.clean([{'word':f'w{i}','say':'x'} for i in range(201)])
        self.assertEqual(pronounce.apply('text',[]),'text');self.assertEqual(pronounce.apply('text',None),'text')
    def test_found_counts_whole_words_and_lists_other_forms(self):
        text='اروتیک و اروتیکی و اروتیکی و اروتیک‌ها و اروتیسم'
        got=pronounce.found([text],pronounce.clean([{'word':'اروتیک','say':'اِروتیک'},{'word':'هیچ','say':'هیچ!'}]))
        self.assertEqual(got[0]['count'],2);self.assertEqual(got[0]['forms'],[{'text':'اروتیکی','count':2}])
        self.assertEqual((got[1]['count'],got[1]['forms']),(0,[]))
if __name__=='__main__':unittest.main()
