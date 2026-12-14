import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, validateUrl } from './safe-fetch';
test('private and special network addresses are never public',()=>{for(const address of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','172.16.0.1','0.0.0.0','::1','fe80::1','fc00::1','::ffff:127.0.0.1','100.64.0.1','224.0.0.1'])assert.equal(isPublicAddress(address),false,address);assert.equal(isPublicAddress('8.8.8.8'),true)});
test('URL validation rejects unsafe protocols, credentials, ports and hosts',()=>{for(const url of ['file:///etc/passwd','ftp://example.com','https://user:pass@example.com','http://localhost','http://127.0.0.1','http://2130706433','http://[::1]','https://example.com:8080','http://service.local'])assert.throws(()=>validateUrl(url),url);assert.equal(validateUrl('https://example.com/article').pathname,'/article')});
