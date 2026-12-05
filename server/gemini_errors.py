"""What went wrong when Gemini answers with an error or an unusable answer, in words a person can act on.

Google's own error message is the best guide (402 "Your prepayment credits are depleted", 403 "API key not valid",
404 "models/x is not found"), so it is passed on, shortened, after a plain sentence about what to do. Before this, an
unexpected status such as 402 fell through to "The AI response was incomplete or unreadable", which sent the owner
looking at the book instead of at the AI Studio balance."""
from __future__ import annotations
import json

STUDIO='Google AI Studio (aistudio.google.com)'

def google_message(body:object)->str:
    """Google's error message from a response body (bytes, text or parsed JSON), or ''."""
    try:
        data=json.loads(body) if isinstance(body,(bytes,str)) else body
        error=data.get('error') if isinstance(data,dict) else None
        if isinstance(data,list) and data and isinstance(data[0],dict):error=data[0].get('error')
        message=error.get('message','') if isinstance(error,dict) else ''
    except (ValueError,TypeError,AttributeError):message=''
    return ' '.join(str(message).split())[:220]

def explain(status:int,body:object=None,model:str='')->tuple[int,str]:
    """(status for our own answer, message) for a failed Gemini request."""
    said=google_message(body);low=said.lower();tail=(' Google said: “'+said+'”') if said else ''
    if status==402 or 'prepayment' in low or 'credits are depleted' in low:
        return 402,'Your Gemini prepaid credits have run out, so Google refused the request. Add credit in '+STUDIO+' under Billing, then try again.'
    if status==429:
        return 429,'Your Gemini quota is used up for now, or the model is busy. Wait a minute and try again; if it keeps happening, check your plan and rate limits in '+STUDIO+'.'+tail
    if status in (401,403) or 'api key not valid' in low or 'api_key_invalid' in low:
        return 502,'Google rejected your Gemini API key. Check the key in Account, and that its project is active in '+STUDIO+'.'+tail
    if status==404:
        return 502,'Google does not offer '+(('the model “'+model+'”') if model else 'this model')+' to your key. Choose another model in Account.'+tail
    if status==400:
        return 502,'Google refused the request as sent.'+(tail or ' Check your model in Account.')
    if status>=500:
        return 503,'Google’s AI service is overloaded or down right now (HTTP '+str(status)+'). Try again in a minute.'+tail
    return 502,'Google returned an error (HTTP '+str(status)+').'+tail

# finishReason values that mean the answer stopped before it was complete.
STOPPED={
 'MAX_TOKENS':'The AI’s answer was too long and was cut off. Try again, or use fewer chapters at once.',
 'SAFETY':'Google’s safety filter stopped the answer. Try again; if it repeats, the passage may need rewording.',
 'PROHIBITED_CONTENT':'Google’s content filter stopped the answer. Try again; if it repeats, the passage may need rewording.',
 'BLOCKLIST':'Google’s content filter stopped the answer. Try again; if it repeats, the passage may need rewording.',
 'SPII':'Google stopped the answer because it seemed to contain personal information.',
 'RECITATION':'Google stopped the answer because it repeated published text too closely. Try again.',
 'MALFORMED_FUNCTION_CALL':'The AI returned a malformed answer. Try again.',
}
def stopped(reason:str|None)->str:
    return STOPPED.get(reason or '','The AI stopped before finishing ('+str(reason)+'). Try again.')
