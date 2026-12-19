import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createHash, webcrypto } from 'node:crypto'
import { OfflineAccess, OFFLINE_FENCE, offlinePermit } from '../src/features/workout-local/offline-access.ts'
import { AuthController } from '../src/features/auth/controller.ts'
import { AuthError } from '../src/features/auth/api.ts'
import { session, scope, USER, OTHER, DEVICE, SESSION } from './fixtures/workout-online-data.mjs'
import { createLocalWorkout } from '../src/features/workout-local/model.ts'
import { acquireEditor } from '../src/features/workout-local/lock.ts'
import { appRecoveryPath, isAppVersion, readVersionPolicy, updateKind } from '../src/pwa/version-policy.ts'

test('iOS launch images match the page background and their portrait device sizes', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
  const links = [...html.matchAll(/rel="apple-touch-startup-image" href="\/(startup\/onyx-\d+x\d+\.png)" media="\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d+)\) and \(orientation: portrait\)"/g)]
  assert.ok(links.some(([, , width]) => width === '393'))
  assert.ok(links.some(([, , width, height, density]) => width === '420' && height === '912' && density === '3'))
  assert.ok(links.some(([, , width]) => width === '430'))
  const canvas = Buffer.from(manifest.background_color.slice(1), 'hex')
  for (const [, path, width, height, density] of links) {
    const png = readFileSync(new URL(`../public/${path}`, import.meta.url))
    assert.equal(png.readUInt32BE(16), Number(width) * Number(density))
    assert.equal(png.readUInt32BE(20), Number(height) * Number(density))
    const palette = png.indexOf('PLTE') + 4
    assert.deepEqual(png.subarray(palette, palette + 6), Buffer.concat([canvas, canvas]))
  }
})
const key={...scope,editorDeviceId:DEVICE,sessionId:SESSION,writerEpoch:'0'}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}}
function permission(){
  let value=null,permit=null,blocked=false
  const storage={getItem:()=>value,setItem:(_key,next)=>{if(blocked)throw Error('storage blocked');value=next}}
  const port={clearOfflinePermit:async()=>{permit=null},saveOfflinePermit:async(next,allowed)=>{assert.ok(allowed());permit=structuredClone(next);return true},offlineSource:async()=>permit?{permit,workout:createLocalWorkout(session()),server:session()}:null}
  const access=new OfflineAccess(port,storage)
  return{access,storage,port,block:()=>{blocked=true}}
}
test('cold resume is an exact last-verified account/generation permission, never an auth session',async()=>{
  const f=permission();assert.equal(await f.access.source(),null)
  await f.access.identity(USER);f.access.scope(scope);await f.access.grant(key,()=>true)
  const source=await f.access.source();assert.ok(source);assert.ok(offlinePermit(source.permit));assert.equal(source.permit.sessionId,SESSION)
  assert.equal(Object.keys(source.permit).length,7)
  assert.equal(new OfflineAccess(f.port,f.storage).matches(source.permit),true)
  assert.deepEqual(JSON.parse(f.storage.getItem(OFFLINE_FENCE)),{nonce:source.permit.nonce,...scope,allowed:true})
  f.access.scope({...scope,dataGeneration:'9007199254740994'});assert.equal(await f.access.source(),null)
})
test('account change, explicit logout, and absent/corrupt fences never expose the old workout',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope);await f.access.grant(key,()=>true)
  await f.access.identity(OTHER);assert.equal(await f.access.source(),null)
  await f.access.identity(USER);f.access.scope(scope);await f.access.grant(key,()=>true)
  await f.access.deny();assert.equal(await f.access.source(),null)
  f.storage.setItem(OFFLINE_FENCE,'{}');assert.equal(await f.access.source(),null)
})
test('a grant committed across logout cannot reopen the synchronous revocation fence',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope)
  const gate=deferred(),original=f.port.saveOfflinePermit
  f.port.saveOfflinePermit=async(p,allowed)=>{await original(p,allowed);await gate.promise;return true}
  const granting=f.access.grant(key,()=>true);await Promise.resolve();await f.access.deny();gate.resolve();await granting
  assert.equal(await f.access.source(),null)
})
test('permit write failure or revoked live authorization never enables cold access',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope)
  await f.access.grant(key,()=>false);assert.equal(await f.access.source(),null)
  f.port.saveOfflinePermit=async()=>{throw Error('IDB aborted')}
  await assert.rejects(f.access.grant(key,()=>true));assert.equal(await f.access.source(),null)
})
test('an admission queued across FINISH cannot publish a permit or raise a storage failure',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope)
  f.port.saveOfflinePermit=async()=>false
  await f.access.grant(key,()=>true)
  assert.equal(JSON.parse(f.storage.getItem(OFFLINE_FENCE)).allowed,false)
  assert.equal(await f.access.source(),null)
  let active=true
  f.port.saveOfflinePermit=async()=>{active=false;throw Error('stale admission')}
  await f.access.grant(key,()=>active)
  assert.equal(await f.access.source(),null)
})
test('concurrent permit commits cannot leave the IDB pointer paired with a different fence nonce',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope)
  const commits=[];let persisted=null
  f.port.saveOfflinePermit=async(next,allowed)=>{
    assert.ok(allowed())
    // Model IDB's last guard passing before its asynchronous commit notification.
    const commit=deferred();commits.push(commit);await commit.promise;persisted=structuredClone(next);return true
  }
  f.port.offlineSource=async()=>persisted?{permit:persisted,server:session(),workout:createLocalWorkout(session())}:null
  const first=f.access.grant(key,()=>true),second=f.access.grant(key,()=>true)
  for(let i=0;i<4;i++)await Promise.resolve()
  commits[0].resolve();await first
  for(let i=0;i<4;i++)await Promise.resolve()
  commits[1].resolve();await second
  const source=await f.access.source();assert.ok(source)
  assert.equal(JSON.parse(f.storage.getItem(OFFLINE_FENCE)).nonce,persisted.nonce)
})
test('a queued permission refresh rechecks authorization after logout instead of reopening local access',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope)
  const commit=deferred();let authorized=true,writes=0
  f.port.saveOfflinePermit=async()=>{writes++;await commit.promise}
  const first=f.access.grant(key,()=>authorized),second=f.access.grant(key,()=>authorized)
  for(let i=0;i<4;i++)await Promise.resolve()
  authorized=false;await f.access.deny();commit.resolve();await Promise.all([first,second])
  assert.equal(writes,1);assert.equal(JSON.parse(f.storage.getItem(OFFLINE_FENCE)).allowed,false)
})
test('refreshing an admitted workout survives a crash that retains the previous durable localStorage fence',async()=>{
  const f=permission();await f.access.identity(USER);f.access.scope(scope);await f.access.grant(key,()=>true)
  const durable=f.storage.getItem(OFFLINE_FENCE)
  await f.access.grant(key,()=>true)
  // Chromium may retain the earlier fence when a newly buffered localStorage write is lost.
  f.storage.setItem(OFFLINE_FENCE,durable)
  assert.ok(await new OfflineAccess(f.port,f.storage).source())
  await f.access.deny();assert.equal(await f.access.source(),null)
})
test('either durable logout barrier suffices; failure of BOTH is reported rather than logout success',async()=>{
  const f=permission();f.port.clearOfflinePermit=async()=>{throw Error('IDB unavailable')};await f.access.deny()
  f.block();await assert.rejects(f.access.deny(),/차단/)
})
function auth(api,boundary){return new AuthController({refreshCsrf:async()=>{},...api},()=>0,()=>{},()=>{},boundary)}
test('network errors, timeouts and a 503 admit only the scoped offline path',async()=>{
  for(const error of [new AuthError('NETWORK'),new AuthError('TIMEOUT'),new AuthError('UNAVAILABLE',503)]){
    const calls=[],c=auth({session:async()=>{throw error}},{identity:async id=>calls.push(id),deny:async()=>calls.push('deny')})
    await c.start();assert.equal(c.getSnapshot().status,'unavailable');assert.equal(c.getSnapshot().offlineNetworkFailure,true);assert.deepEqual(calls,[]);assert.equal(c.getSnapshot().userId,null)
  }
})
test('definitive anonymous session followed by CSRF network loss never permits offline cold resume',async()=>{
  const calls=[],c=auth({session:async()=>null,refreshCsrf:async()=>{throw new AuthError('NETWORK')}},{identity:async id=>calls.push(id),deny:async()=>{}})
  await c.start();assert.deepEqual(calls,[null]);assert.equal(c.getSnapshot().offlineNetworkFailure,false)
})
test('logout revokes local access BEFORE a failing network request; no fake logout ACK',async()=>{
  const calls=[],c=auth({session:async()=>({userId:USER}),logout:async()=>{calls.push('logout');throw new AuthError('NETWORK')}},{identity:async()=>{},deny:async()=>{calls.push('deny')}})
  await c.start();await c.logout();assert.deepEqual(calls,['deny','logout']);assert.equal(c.getSnapshot().status,'authenticated');assert.equal(c.getSnapshot().offlineNetworkFailure,false)
})
test('warm transport loss suspends authenticated sending and requires a fresh session before resume',async()=>{
  let count=0
  const c=auth({session:async()=>{if(++count===2)throw new AuthError('NETWORK');return{userId:USER}},workoutRequest:async()=>{throw new AuthError('NETWORK')}},{identity:async()=>{},deny:async()=>{}})
  await c.start();await assert.rejects(c.workoutRequest(USER,'/api/v1/workout-settings','GET',undefined,new AbortController().signal))
  assert.equal(c.getSnapshot().status,'unavailable');assert.equal(c.getSnapshot().localWorkoutUserId,USER)
  await c.restore();assert.equal(count,3);assert.equal(c.getSnapshot().status,'authenticated')
})
test('simultaneous tab read failures share a session check and keep the authenticated shell when it succeeds',async()=>{
  const gate=deferred(), calls=[]
  const c=auth({session:async()=>{calls.push('session');if(calls.length>1)await gate.promise;return{userId:USER}},
    workoutRequest:async()=>{throw new AuthError('TIMEOUT')}},{identity:async()=>{},deny:async()=>{}})
  await c.start()
  const read=()=>c.workoutRequest(USER,'/api/v1/workout-settings','GET',undefined,new AbortController().signal)
  const errors=Promise.all([assert.rejects(read(),{code:'TIMEOUT'}),assert.rejects(read(),{code:'TIMEOUT'})])
  await new Promise(done=>setImmediate(done))
  assert.equal(c.getSnapshot().status,'authenticated');assert.equal(calls.length,2)
  gate.resolve();await errors
  assert.equal(c.getSnapshot().status,'authenticated');assert.equal(calls.length,2)
})
test('401 revokes durable cold permission while existing in-memory workout policy stays explicit',async()=>{
  const calls=[],c=auth({session:async()=>({userId:USER}),workoutRequest:async()=>{throw new AuthError('AUTHENTICATION_REQUIRED',401)}},{identity:async()=>{},deny:async()=>{calls.push('deny')}})
  await c.start();await assert.rejects(c.workoutRequest(USER,'/api/v1/workout-settings','GET',undefined,new AbortController().signal))
  assert.deepEqual(calls,['deny']);assert.equal(c.getSnapshot().offlineNetworkFailure,false)
})
test('a concurrent stale GET cancelled after transport loss cannot revoke the offline permission',async()=>{
  const calls=[],gate=deferred(),c=auth({session:async()=>({userId:USER}),workoutRequest:async()=>{await gate.promise;return{status:200,data:{}}}},{identity:async()=>{},deny:async()=>{calls.push('deny')}})
  await c.start();const request=c.workoutRequest(USER,'/api/v1/workout-settings','GET',undefined,new AbortController().signal)
  c.networkUnavailable();gate.resolve();await assert.rejects(request,error=>error.code==='NETWORK')
  assert.deepEqual(calls,[]);assert.equal(c.getSnapshot().offlineNetworkFailure,true)
})
test('a reconnect check retains local consent eligibility while pending, then a definitive refusal clears it',async()=>{
  let read=async()=>{throw new AuthError('NETWORK')}
  const c=auth({session:()=>read()},{identity:async()=>{},deny:async()=>{}});await c.start()
  const gate=deferred();read=()=>gate.promise;const restoring=c.restore()
  assert.equal(c.getSnapshot().offlineNetworkFailure,true);assert.equal(c.getSnapshot().pending,'restore')
  gate.resolve(null);await restoring;assert.equal(c.getSnapshot().offlineNetworkFailure,false);assert.equal(c.getSnapshot().status,'anonymous')
})
test('an old in-flight request completed during reauthentication cannot invalidate the verified new context',async()=>{
  const calls=[],gate=deferred(),c=auth({session:async()=>({userId:USER}),workoutRequest:async()=>gate.promise},{identity:async()=>{},deny:async()=>{calls.push('deny')}})
  await c.start();const request=c.workoutRequest(USER,'/api/v1/workout-settings','GET',undefined,new AbortController().signal)
  await c.restore();gate.resolve({status:200,data:{}})
  await assert.rejects(request,{code:'REQUEST_SUPERSEDED'});assert.deepEqual(calls,[]);assert.equal(c.getSnapshot().status,'authenticated')
})
test('editor release can await the browser lock request completion before a new epoch mounts',async()=>{
  let held=false
  const locks={request:async(_name,_options,fn)=>{held=true;await fn({});held=false}}
  const lease=await acquireEditor(key,locks);assert.ok(held);await lease.release();assert.equal(held,false);assert.equal(lease.held(),false)
})

const template=readFileSync(new URL('../src/pwa/worker.js',import.meta.url),'utf8')
function worker({version=5,previousSafe=true,wrongBytes=false,extraPaths=[],windows=[],minimumSupportedVersion='0.13.0'}={}){
  const events={},writes=[],deletes=[],net=[]
  const bytes='public immutable build bytes',digest=createHash('sha256').update(bytes).digest('hex')
  const config={id:'test',workoutDatabaseVersion:5,appFiles:['/assets/app.js'],
    assets:['/index.html','/assets/app.js',...extraPaths].map(path=>({path,sha256:digest}))}
  const store=new Map(),db={version,close(){},transaction(){return {}}}
  const workoutStorageTransition={workoutDatabaseName:'overload.workout.v1',isEarlierWorkoutStorage:version=>version>=2&&version<=4,
    appRecoveryPath,isAppVersion,readVersionPolicy,updateKind,workoutStores:[],hasWorkoutStorageLayout:()=>true,canUpgradeWorkoutStorage:async()=>previousSafe}
  const idb={open(name,...args){assert.equal(name,'overload.workout.v1');assert.equal(args.length,0);const req={result:db,transaction:{abort(){queueMicrotask(()=>req.onerror())}}};queueMicrotask(()=>{if(version===0)req.onupgradeneeded();else req.onsuccess()});return req}}
  const cache={put:async(path,response)=>{writes.push(path);store.set(path,response)},match:async path=>store.get(path)?.clone()}
  const previousHtml='<meta name="overload-release" content="v0.13.1">'
  const previousCache={match:async path=>path==='/index.html'?new Response(previousHtml):path==='https://example.test/?overload-activated=old'?new Response(null,{status:204}):undefined}
  const lifecycle=[]
  const self={location:{origin:'https://example.test'},clients:{matchAll:async()=>windows,claim:async()=>lifecycle.push('claim')},
    skipWaiting:async()=>lifecycle.push('skipWaiting'),addEventListener:(type,fn)=>events[type]=fn}
  const cacheFor = name => name === 'overload-static-shell-v1-old' ? previousCache : cache
  runInNewContext(template.replace('__SHELL_CONFIG__',JSON.stringify(config)),{self,indexedDB:idb,workoutStorageTransition,AbortSignal,URL,Response,Uint8Array,crypto:webcrypto,caches:{open:async name=>cacheFor(name),match:(path,options)=>cacheFor(options?.cacheName).match(path),keys:async()=>['overload-static-shell-v1-old','other-app-cache'],delete:async name=>deletes.push(name)},fetch:async(path,options)=>{
    net.push({path,options})
    if (path === '/api/v1/app-version') return Response.json({ latestVersion:'0.20.0',minimumSupportedVersion })
    return new Response(wrongBytes?'personal or wrong deploy':bytes)
  }})
  const install=()=>{let pending;events.install({waitUntil:p=>pending=p});return pending}
  const fetchPath=(path,{mode='cors',method='GET'}={})=>{let result;events.fetch({request:{url:new URL(path,self.location.origin).href,mode,method},respondWith:p=>result=p});return result}
  const activate=()=>{let pending;events.activate({waitUntil:p=>pending=p});return pending}
  const apply=async (id,type='APPLY_RELEASE')=>{let pending,reply;events.message({source:{id:'primary',type:'window'},
    data:{id,type},ports:[{postMessage:x=>reply=x}],waitUntil:p=>pending=p});await pending;return reply}
  return{events,install,activate,apply,fetchPath,writes,deletes,net,config,lifecycle,previousHtml,setPreviousSafe:value=>{previousSafe=value}}
}
test('worker precaches only digest-verified public assets with credentials omitted',async()=>{
  const w=worker();await w.install();assert.deepEqual(w.writes,['/index.html','/assets/app.js']);assert.equal(w.net[0].options.credentials,'omit');assert.equal(w.net[0].options.redirect,'error')
  for(const path of ['/api/v1/auth/session','/api/v1/workout-sessions','/oauth2/authorization/google','/auth/complete','https://accounts.google.com/','/?code=secret'])assert.equal(w.fetchPath(path,{mode:'navigate'}),undefined,path)
  assert.equal((await w.fetchPath('/',{mode:'navigate'})).status,200)
  assert.equal((await w.fetchPath('/account',{mode:'navigate'})).status,200)
  assert.equal(w.net.length,2)
  assert.equal(w.fetchPath('/assets/app.js',{method:'POST'}),undefined)
})
test('wrong deployment/personalized bytes abort install BEFORE any cache write',async()=>{
  const w=worker({wrongBytes:true});await assert.rejects(w.install(),/differs/);assert.deepEqual(w.writes,[])
  const response=await w.fetchPath('/',{mode:'navigate'})
  assert.equal(response.status,302)
  assert.equal(response.headers.get('location'),'https://example.test/app-recovery.html')
  assert.deepEqual(w.writes,[])
  assert.equal(w.net.at(-1).options.credentials,'omit')
})
test('normal navigation repairs missing shell entries when verified bytes still exist',async()=>{
  const w=worker()
  const response=await w.fetchPath('/',{mode:'navigate'})
  assert.equal(await response.text(),'public immutable build bytes')
  assert.deepEqual(w.writes.sort(),['/assets/app.js','/index.html'])
  const reads=w.net.length
  assert.equal((await w.fetchPath('/',{mode:'navigate'})).status,200)
  assert.equal(w.net.length,reads)
})
test('worker bypasses video API and CDN even if included in the shell manifest',async()=>{
  const paths=['/api/v1/standard-exercises/demo-video','https://cdn.exercisedb.dev/videos/sample.mp4']
  const w=worker({extraPaths:paths});await w.install()
  for(const path of paths){
    assert.ok(w.net.every(request=>request.path!==path))
    assert.ok(!w.writes.includes(path))
    assert.equal(w.fetchPath(path),undefined)
  }
})
test('worker aborts absent DB creation, accepts current or proven v4 storage and rejects unverified storage without writes',async()=>{
  await worker({version:0}).install();await worker({version:5}).install()
  const previous=worker({version:4});await previous.install();await previous.activate();assert.deepEqual(previous.deletes,[])
  await worker({version:2}).install()
  for(const version of [1,6]){const w=worker({version});await assert.rejects(w.install(),/Unverified workout storage/);assert.deepEqual(w.writes,[])}
})
test('a legacy Worker can install verified files while protected v3 data requires explicit recovery',async()=>{
  const w=worker({version:3,previousSafe:false,minimumSupportedVersion:'0.15.0',windows:[{id:'primary'}]})
  await w.install()
  assert.equal((await w.apply('test')).error,'workout')
  await w.activate()
  assert.deepEqual(w.deletes,[])
  assert.deepEqual(w.lifecycle,[])
  assert.equal((await w.fetchPath('/',{mode:'navigate'})).headers.get('location'),'https://example.test/app-recovery.html')
  assert.equal(await (await w.fetchPath(appRecoveryPath,{mode:'navigate'})).text(),'public immutable build bytes')
})
test('a new protected v4 write after Worker installation preserves the previous verified shell',async()=>{
  const w=worker({version:4,windows:[{id:'primary'}]})
  await w.install();w.setPreviousSafe(false)
  await w.activate()
  assert.deepEqual(w.deletes,[])
  assert.equal(await (await w.fetchPath('/',{mode:'navigate'})).text(),w.previousHtml)
  assert.equal((await w.apply('test')).error,'workout')
  w.setPreviousSafe(true)
  assert.equal((await w.apply('test','CLAIM_RELEASE')).id,'test')
  assert.equal(await (await w.fetchPath('/',{mode:'navigate'})).text(),'public immutable build bytes')
})
test('worker claims a verified consenting window and preserves workout storage',async()=>{
  assert.doesNotMatch(template,/objectStore\(|\.put\(.*workout|sync['"]/)
  const automatic=worker()
  await automatic.activate()
  assert.deepEqual(automatic.lifecycle,[])
  assert.deepEqual(automatic.deletes,['overload-static-shell-v1-old'])
  const multiple=worker({windows:[{id:'primary'},{id:'other'}]})
  assert.equal((await multiple.apply('test')).error,'other-windows')
  assert.equal((await multiple.apply('test','CLAIM_RELEASE')).error,'other-windows')
  assert.equal((await multiple.apply('test','CHECK_RELEASE_WINDOW')).error,'other-windows')
  assert.deepEqual(multiple.lifecycle,[])
  const single=worker({windows:[{id:'primary'}]})
  assert.equal((await single.apply('test','GET_RELEASE')).activated,false)
  assert.equal(await single.apply('wrong-build'),undefined)
  assert.equal((await single.apply('test','CHECK_RELEASE_WINDOW')).id,'test')
  assert.deepEqual(single.lifecycle,[])
  assert.equal((await single.apply('test')).id,'test')
  await single.activate()
  assert.equal((await single.apply('test','GET_RELEASE')).activated,true)
  assert.deepEqual(single.lifecycle,['skipWaiting','claim'])
  const uncontrolled=worker({windows:[{id:'primary'}]})
  assert.equal((await uncontrolled.apply('test','CLAIM_RELEASE')).id,'test')
  assert.deepEqual(uncontrolled.lifecycle,['claim'])
  const earlier=worker({version:1,windows:[{id:'primary'}]})
  assert.equal((await earlier.apply('test','CHECK_RELEASE_WINDOW')).error,'activation')
})
