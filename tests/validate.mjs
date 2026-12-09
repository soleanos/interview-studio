import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const dir=process.argv[2],password=process.argv[3]||process.env.STUDIO_PASSPHRASE;
if(!dir||!password)throw Error('Usage: node tests/validate.mjs <dist-dir> [passphrase] (or set STUDIO_PASSPHRASE)');
const b=JSON.parse(readFileSync(join(dir,'recruiter.enc.json'),'utf8')),enc=new TextEncoder(),dec=new TextDecoder(),c=webcrypto.subtle;
const bytes=v=>Buffer.from(v,'base64');
async function key(p,s){return c.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:s,iterations:600000},await c.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
const params={name:'AES-GCM',iv:bytes(b.iv),additionalData:enc.encode('interview-studio/payload/v2')};
const k=await key(password,bytes(b.salt));const wrong=await key('incorrect password',bytes(b.salt));await assert.rejects(c.decrypt(params,wrong,bytes(b.data)));console.log('PASS wrong password rejected');
const plain=JSON.parse(dec.decode(await c.decrypt(params,k,bytes(b.data))));assert.equal(plain.scripts.length,4);const scope={window:{}};for(const s of plain.scripts.slice(0,3))vm.runInNewContext(s,scope);new vm.Script(plain.scripts[3]);const {QUESTIONS,EXERCISES,CORRECTIONS}=scope.window;assert.equal(QUESTIONS.length,226);assert.equal(new Set(QUESTIONS.map(q=>q.id)).size,226);assert.equal(EXERCISES.length,7);assert(EXERCISES.every(e=>CORRECTIONS[e.id]));console.log('PASS 226 unique questions and seven matched exercises');
const tampered=bytes(b.data);tampered[0]^=1;await assert.rejects(c.decrypt(params,k,tampered));console.log('PASS modified ciphertext rejected');
assert.deepEqual(readdirSync(dir).sort(),['.nojekyll','.studio-build','candidate.js','exercise.html','exercises.js','index.html','recruiter.enc.json','recruiter.html','style.css','unlock.js'].sort());for(const name of readdirSync(dir)){if(name==='recruiter.enc.json')continue;const s=readFileSync(join(dir,name),'utf8');assert(!s.includes(QUESTIONS[0].a));assert(!s.includes(CORRECTIONS[EXERCISES[0].id][0]));}console.log('PASS public allowlist: no plaintext question bank or corrections');
const vk=await key(password,webcrypto.getRandomValues(new Uint8Array(16))),vp={name:'AES-GCM',iv:webcrypto.getRandomValues(new Uint8Array(12)),additionalData:enc.encode('interview-studio/vault/v2')};const note='Test fictif de note candidat';const v=await c.encrypt(vp,vk,enc.encode(note));assert.equal(dec.decode(await c.decrypt(vp,vk,v)),note);assert(!Buffer.from(v).includes(note));console.log('PASS Web Crypto encrypted storage roundtrip');
