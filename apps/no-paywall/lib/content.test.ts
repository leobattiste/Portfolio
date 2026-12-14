import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
test('DOM processing does not execute publisher scripts and strips executable HTML',()=>{
 const dom=new JSDOM('<html><body><script>globalThis.publisherScriptRan=true</script><p>A public article.</p></body></html>');
 assert.equal((dom.window as unknown as {publisherScriptRan?:boolean}).publisherScriptRan,undefined);
 const clean=createDOMPurify(dom.window).sanitize('<p onclick="alert(1)">Article <strong>text</strong></p><script>alert(1)</script><a href="javascript:alert(1)">unsafe link</a><iframe src="https://example.com"></iframe>',{ALLOWED_TAGS:['p','strong','a'],ALLOWED_ATTR:['href']});
 assert.match(clean,/<strong>text<\/strong>/);assert.doesNotMatch(clean,/onclick|javascript:|<script|<iframe/);dom.window.close();
});
