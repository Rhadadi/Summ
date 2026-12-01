// Telegram shows its Instant View button under a plain link only once its team approves the site's template
// (deploy/telegram-instant-view.txt). Until then, and after, a t.me/iv link carrying the template's rhash shows the button
// to everyone. The rhash belongs to osareh.duckdns.org's template on instantview.telegram.org; it is public by design.
export const IV_RHASH='8f923cf09a38a0';
export const instantViewLink=(url:string)=>'https://t.me/iv?url='+encodeURIComponent(url)+'&rhash='+IV_RHASH;
// Telegram's share sheet (app or web) with the Instant View link and the book's title as the message.
export const telegramShareLink=(url:string,text:string)=>'https://t.me/share/url?url='+encodeURIComponent(instantViewLink(url))+'&text='+encodeURIComponent(text);
