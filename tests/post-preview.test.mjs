import test from 'node:test';
import assert from 'node:assert/strict';
import { postBodyText, postPreview } from '../src/lib/post-preview.ts';

test('card descriptions take priority and stay complete', () => {
 const caption='A description that the author supplied, without an artificial length limit. '.repeat(8).trim();
 assert.deepEqual(postPreview({caption,html:'<p>Full post body</p>'}),{text:caption,excerpt:false});
});

test('fallback excerpts decode rich text without breaking inline words or joining paragraphs', () => {
 const html='<h2>A &amp; B</h2><p>A de<strong>sign</strong>er’s story&nbsp;with &#x1F4F7;.</p><p>Next<br>line &lt;is text&gt;.</p>';
 assert.equal(postBodyText(html),'A & B A designer’s story with 📷. Next line <is text>.');
 assert.deepEqual(postPreview({caption:'  ',html}),{text:'A & B A designer’s story with 📷. Next line <is text>.',excerpt:true});
});

test('hidden markup and empty editor paragraphs do not appear as excerpt text', () => {
 assert.equal(postBodyText('<script>hidden()</script><style>p { color: red }</style><template><p>Hidden too</p></template><p>Visible</p>'),'Visible');
 assert.deepEqual(postPreview({caption:'',html:'<p><br></p><p>&nbsp;</p><img src="cover.jpg" alt="Cover">'}),{text:'',excerpt:false});
 assert.deepEqual(postPreview({caption:'',html:''}),{text:'',excerpt:false});
});
