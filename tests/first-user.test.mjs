import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectFirstUser,validateFirstUser} from '../packages/cli/src/first-user.mjs';
test('first-user prompts are short English, email is normalized and password masked',async()=>{
 const calls=[];const user=await collectFirstUser({input:async options=>{calls.push(options);return ' Admin@Example.test ';},password:async options=>{calls.push(options);return 'a-private-test-passphrase';}});
 assert.equal(user.email,'admin@example.test');assert.deepEqual(calls.map(c=>c.message),['Admin email','Admin password']);assert.equal(calls[1].mask,'*');
 assert.equal(calls[0].validate('invalid'),'Enter a valid email');assert.notEqual(calls[1].validate('short'),true);
});
test('invalid bootstrap identities/password sizes fail before database work',()=>{
 for(const input of [{email:'a',password:'valid-long-password'},{email:'a@b.test',password:'short'},{email:'a@b.test',password:'x'.repeat(1025)},{email:'a\nb@c.test',password:'valid-long-password'}])assert.throws(()=>validateFirstUser(input));
});
