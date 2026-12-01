import test from 'node:test';
import assert from 'node:assert/strict';
import{IV_RHASH,instantViewLink,telegramShareLink}from'../src/telegram.ts';

test('a book link becomes a Telegram Instant View link, and Telegram shares that link',()=>{
 const iv=instantViewLink('https://osareh.duckdns.org/b/salt-fat-acid-heat');
 assert.equal(iv,'https://t.me/iv?url=https%3A%2F%2Fosareh.duckdns.org%2Fb%2Fsalt-fat-acid-heat&rhash='+IV_RHASH);
 const u=new URL(telegramShareLink('https://osareh.duckdns.org/b/x','نمک، چربی'));
 assert.equal(u.origin+u.pathname,'https://t.me/share/url');
 assert.equal(u.searchParams.get('url'),instantViewLink('https://osareh.duckdns.org/b/x'));
 assert.equal(u.searchParams.get('text'),'نمک، چربی');
});
