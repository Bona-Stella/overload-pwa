import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApi } from '../src/features/auth/api.ts'
import { AuthController, returnFlow } from '../src/features/auth/controller.ts'

const USER='10000000-1111-4222-8333-000000000001',OTHER='20000000-1111-4222-8333-000000000002'
const EMAIL={id:'30000000-1111-4222-8333-000000000003',provider:'email'},GOOGLE={id:'40000000-1111-4222-8333-000000000004',provider:'google'}
const CHALLENGE='60000000-1111-4222-8333-000000000006'
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})
function fake(identities=[EMAIL],contact={status:'VERIFIED',maskedEmail:'a•••@e•••.test'}) {
  let session={userId:USER},now=1_800_000_000_000,list=[...identities]
  const calls=[]
  const api={
    session:async()=>{calls.push('session');return session},refreshCsrf:async()=>{calls.push('csrf')},clearCsrf:()=>calls.push('clear-csrf'),
    identities:async()=>{calls.push('identities');return [...list]},contact:async()=>{calls.push('contact');return contact},
    unlinkIdentity:async identity=>{calls.push(['unlink',identity]);list=list.filter(x=>x.id!==identity.id)},
    requestEmailProof:async()=>{calls.push('mail');return {challengeId:CHALLENGE,localCode:false}},
    verifyEmailProof:async()=>{calls.push('otp');contact={...contact,emailProof:{verifiedAt:new Date(now).toISOString(),validUntil:now+600_000}}},
    logout:async()=>{session=null;calls.push('logout')},
  }
  const controller=new AuthController(api,()=>now,()=>{throw Error('Unexpected navigation')},()=>{})
  return {api,controller,calls,setSession:x=>session=x,setIdentities:x=>list=x,advance:x=>now+=x}
}
async function open(f){await f.controller.start();await f.controller.openAccount()}
test('Google complete path rereads session/identities and does not infer a new link from URL',async()=>{
  assert.equal(returnFlow('/account/link/complete'),'link-complete');assert.equal(returnFlow('/account/link/failed'),'link-failed')
  for(const identities of [[EMAIL],[EMAIL,GOOGLE]]) {
    const f=fake(identities);await f.controller.start('link-complete');assert.equal(f.controller.getSnapshot().accountOpen,true);assert.ok(f.calls.includes('identities'))
    if(identities.length===1)assert.equal(f.controller.getSnapshot().issue.code,'GOOGLE_LINK_NOT_CONFIRMED')
    else assert.match(f.controller.getSnapshot().accountSuccess?.message,/Google 로그인 수단 연결을 확인/)
    assert.ok(!f.calls.includes('link-form'));assert.ok(!f.calls.includes('mail'))
  }
})
test('Google failed callback is generic for cancellation/conflict/expiry and never claims specific HTTP cause',async()=>{
  const f=fake([EMAIL,GOOGLE]);await f.controller.start('link-failed');assert.equal(f.controller.getSnapshot().issue.code,'GOOGLE_LINK_FAILED');assert.match(f.controller.getSnapshot().issue.message,/연결됐는지 확인하지 못했어요/);assert.ok(!f.controller.getSnapshot().notice)
})
test('anonymous Google LINK return never reports success and displays a safe failure or login requirement',async()=>{
  for(const flow of ['link-complete','link-failed']) {
    const f=fake();f.setSession(null);await f.controller.start(flow)
    assert.equal(f.controller.getSnapshot().status,'anonymous');assert.equal(f.controller.getSnapshot().accountOpen,false)
    assert.equal(f.controller.getSnapshot().issue.code,flow==='link-complete'?'AUTHENTICATION_REQUIRED':'GOOGLE_LINK_FAILED')
    assert.ok(!f.calls.includes('identities'));assert.equal(f.controller.getSnapshot().notice,'')
  }
})

test('LINK uses a CSRF protected bodyless POST and accepts only the fixed Google endpoint',async()=>{
  for (const origin of ['https://accounts.google.com','https://accounts.google.com.example.test','http://accounts.google.com']) {
    const url=origin+'/o/oauth2/v2/auth?state=fixture&nonce=fixture&code_challenge=fixture'
    const api=new AuthApi(async(path,init)=>{
      if(path.endsWith('/csrf'))return json({headerName:'X-CSRF-TOKEN',token:'fixture'})
      assert.equal(path,'/oauth2/link/google')
      assert.equal(init.headers['X-CSRF-TOKEN'],'fixture')
      assert.equal(init.method,'POST')
      assert.equal(init.redirect,'error')
      assert.equal(init.body,undefined)
      return json({authorizationUrl:url})
    })
    if(origin==='https://accounts.google.com')assert.equal(await api.startGoogleLink(),url)
    else await assert.rejects(api.startGoogleLink())
    await assert.rejects(api.unlinkIdentity(EMAIL))
  }
})
test('proof returns to Google unlink, never auto-executes and rechecks owner and target',async()=>{
  for(const change of ['none','owner','identity','cancel']){
    const f=fake([EMAIL,GOOGLE])
    await open(f)
    await f.controller.startSecurityAction('unlink')
    await f.controller.requestEmailProof()
    await f.controller.verifyEmailProof('012345')
    assert.equal(f.controller.getSnapshot().account.action,'unlink')
    assert.equal(f.calls.filter(Array.isArray).length,0)
    if(change==='owner')f.setSession({userId:OTHER})
    if(change==='identity')f.setIdentities([EMAIL])
    if(change==='cancel')await f.controller.cancelAction()
    await Promise.all([f.controller.confirmGoogle(),f.controller.confirmGoogle()])
    assert.equal(f.calls.filter(Array.isArray).length,change==='none'?1:0)
  }
})
