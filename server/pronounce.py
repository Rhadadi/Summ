"""Pronunciation fixes: a book's list of words a voice misreads, each with a way of writing it that the voice reads right
(for Persian, usually the word with its short vowels marked: اروتیک → اِروتیک). Narration sends the fixed text, so the
chapters that contain a fixed word count as changed and can be made again on their own.

A fix replaces whole words only: never inside a longer word, nor right after a zero-width joiner (the «روم» of «می‌روم»).
A joined ending stays (اروتیک‌ترین → اِروتیک‌ترین), and so does a vowel mark after the word. Attached endings make another
word (اروتیکی), which needs its own fix; found() lists such forms. Arabic and Persian ye and kaf match each other, Latin
letters match in any case, and longer entries win over shorter ones they contain."""
from __future__ import annotations
import functools,re
from collections import Counter

MAX_ENTRIES=200
_MARKS='ً-ٰٟ'  # Arabic-script vowel marks (fatha, kasra, damma, shadda, sukun …)
_BEFORE=rf'(?<![\w‌{_MARKS}])'
_AFTER=r'(?!\w)'
_ALIKE={'ی':'[یيى]','ي':'[یيى]','ى':'[یيى]','ک':'[کك]','ك':'[کك]'}

def _key(word:str)->str:
    """The form two spellings of one word share: Persian ye and kaf, any case, single spaces."""
    return ' '.join(word.translate(str.maketrans('يىك','ییک')).casefold().split())

def _body(word:str)->str:
    return r'[^\S\n]+'.join(''.join(_ALIKE.get(ch) or re.escape(ch) for ch in part) for part in word.split())  # never across paragraphs

def clean(entries:list[dict])->list[dict]:
    """Trimmed, without blanks or no-ops, one entry per word (the last one given wins), in the order given."""
    out:dict[str,dict]={}
    for e in entries:
        word=' '.join(str(e.get('word') or '').split());say=' '.join(str(e.get('say') or '').split())
        if not word or not say or not re.search(r'\w',word) or word==say:continue
        out.pop(_key(word),None);out[_key(word)]={'word':word,'say':say}
    if len(out)>MAX_ENTRIES:raise ValueError(f'Keep the list to {MAX_ENTRIES} words.')
    return list(out.values())

@functools.lru_cache(maxsize=64)
def _compiled(pairs:tuple[tuple[str,str],...])->tuple[re.Pattern,dict[str,str]]:
    words=sorted((w for w,_ in pairs),key=len,reverse=True)
    return re.compile(_BEFORE+'(?:'+'|'.join(_body(w) for w in words)+')'+_AFTER,re.IGNORECASE),{_key(w):s for w,s in pairs}

def apply(text:str,entries:list[dict]|None)->str:
    if not entries:return text
    rx,say=_compiled(tuple((e['word'],e['say']) for e in entries))
    return rx.sub(lambda m:say.get(_key(m.group(0)),m.group(0)),text)

def found(texts:list[str],entries:list[dict])->list[dict]:
    """Each entry with how often its word appears as a whole word, and the longer words that start with it (other forms,
    such as اروتیکی for اروتیک, which the entry does not cover), most frequent first."""
    joined='\n'.join(texts);out=[]
    for e in entries:
        body=_body(e['word'])
        count=sum(1 for _ in re.finditer(_BEFORE+body+_AFTER,joined,re.IGNORECASE))
        forms=Counter(m.group(0) for m in re.finditer(_BEFORE+body+rf'[{_MARKS}]*\w[\w{_MARKS}]*',joined,re.IGNORECASE))
        out.append({**e,'count':count,'forms':[{'text':t,'count':n} for t,n in forms.most_common(3)]})
    return out
