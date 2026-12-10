import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const repo=resolve('.');
const deps=repo+'/web/node_modules/';
const { Actor,HttpAgent }=await import(deps+'@icp-sdk/core/lib/esm/agent/index.js');
const { IDL }=await import(deps+'@icp-sdk/core/lib/esm/candid/index.js');
const { Principal }=await import(deps+'@icp-sdk/core/lib/esm/principal/index.js');
const { verifyRequestResponsePair }=await import(deps+'@dfinity/response-verification/dist/nodejs/nodejs.js');
const { chromium }=await import(process.env.PLAYWRIGHT_MODULE);
const project=resolve('.local/final-qualification/local-exact'), out=resolve('.local/final-qualification/exact-browser');
await mkdir(out,{recursive:true});
const agent=await HttpAgent.create({host:'http://127.0.0.1:4996',shouldFetchRootKey:true});
const definitions={
  nexus:'5i3qr-tyaaa-aaaar-qcjaq-cai', inspector:'mepoc-vyaaa-aaaas-am2cq-cai',
  standalone:'s45ab-wiaaa-aaaar-qcifq-cai', map:'mnmf6-dqaaa-aaaas-am2da-cai'
};
const urlFor=role=>'https://'+definitions[role]+'.icp.net';
const principal=role=>Principal.fromText(execFileSync('dfx',['canister','id','--network','local',role],{
  cwd:project,env:{...process.env,DFX_IDENTITY:'codex_local'},encoding:'utf8'
}).trim());
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const certs=[], cache=new Map();
const headers=IDL.Vec(IDL.Tuple(IDL.Text,IDL.Text)), blob=IDL.Vec(IDL.Nat8);
const httpRequest=IDL.Record({method:IDL.Text,url:IDL.Text,headers,body:blob,certificate_version:IDL.Opt(IDL.Nat16)});
const httpResponse=IDL.Record({status_code:IDL.Nat16,headers,body:blob});
const api=()=>IDL.Service({http_request:IDL.Func([httpRequest],[httpResponse],['query'])});
const origins=new Map(Object.keys(definitions).map(role=>{
  const id=principal(role);
  return [urlFor(role),{role,id,actor:Actor.createActor(api,{agent,canisterId:id})}];
}));
async function asset(url) {
  if(!cache.has(url.href)) cache.set(url.href,(async()=>{
    const {role,id,actor}=origins.get(url.origin);
    const input={method:'GET',url:url.pathname+url.search,headers:[],body:[],certificate_version:[2]};
    const reply=await actor.http_request(input);
    const proof=verifyRequestResponsePair(input,reply,id.toUint8Array(),BigInt(Date.now())*1_000_000n,300_000_000_000n,agent.rootKey,2);
    assert.equal(proof.verificationVersion,2);
    const body=Buffer.from(proof.response.body);
    assert.deepEqual(body,Buffer.from(reply.body));
    const headers=Object.fromEntries(proof.response.headers.map(([key,value])=>[key.toLowerCase(),value]));
    const csp=headers['content-security-policy'];
    if ((role==='inspector'||role==='map')&&url.pathname==='/embed' || role==='standalone'&&url.pathname==='/firewall')
      assert.ok(csp.endsWith('frame-ancestors '+urlFor('nexus')),csp);
    if (/^\/(?:app|styles|replay)\.[a-f0-9]{64}\./.test(url.pathname)) assert.equal(sha(body),url.pathname.split('.')[1]);
    certs.push({role,path:input.url,status:proof.response.statusCode,csp,sha256:sha(body)});
    return {status:proof.response.statusCode,headers,body};
  })());
  return cache.get(url.href);
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
const runs=[];
const priorZip=await readFile('.local/production-earlier-merge.zip');
const legacyManifest=execFileSync('unzip',['-p','.local/production-earlier-merge.zip','manifest.json']);
const legacyCase=JSON.parse(legacyManifest).caseSha256, legacyRevision=sha(legacyManifest);
const download=async(page,button)=>{
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()]);
  return {name:file.suggestedFilename(),bytes:await readFile(await file.path())};
};
try {
  for (const [profile,width] of [['nexus',1280],['standalone',390]]) {
    const context=await browser.newContext({viewport:{width,height:910},acceptDownloads:true,serviceWorkers:'block'});
    const unexpected=[], errors=[];
    await context.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(!origins.has(url.origin)||req.method()!=='GET'||url.pathname.startsWith('/api/')){
        unexpected.push({method:req.method(),origin:url.origin,path:url.pathname}); return route.abort();
      }
      try { return await route.fulfill(await asset(url)); }
      catch(error) { errors.push(error.message); return route.abort(); }
    });
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(urlFor(profile));
    let editor=page;
    if(profile==='nexus'){
      await page.getByRole('button',{name:'Open prepared example',exact:true}).click();
      const view=name=>page.getByRole('navigation',{name:'Views'}).getByRole('button',{name,exact:true});
      await view('Subnet Split Review').click();
      const mapFrame=page.locator('iframe[src^="'+urlFor('map')+'"]');
      await mapFrame.first().waitFor({state:'attached'});
      await page.frameLocator('iframe[src^="'+urlFor('map')+'"]').first().locator('body').waitFor({state:'attached'});
      await view('Subnet operations review').click();
      editor=page.frameLocator('iframe[title="Subnet operations review"]');
    } else await page.getByRole('button',{name:'Subnet operations review',exact:true}).click();
    await editor.getByText('Recorded subnet operation cases',{exact:true}).click();
    const pick=id=>editor.getByRole('button',{name:new RegExp('^#'+id+' ·')});
    await pick(145487).click();
    const review=editor.locator('.subnet-operation-review');
    const heading=review.locator('h2');
    await heading.getByText('#145487',{exact:true}).waitFor();
    assert.match(await heading.innerText(),/Recorded.*Registry 67096/);
    assert.equal(await heading.evaluate(el=>el.ownerDocument.activeElement===el),true);
    assert.match(await review.innerText(),/11 distinct source ranges.*[\s\S]*10 observed source ranges overlap 10 migration entries/);
    const publication=review.locator('.markdown-preview');
    const summary=review.getByLabel('Reviewer summary',{exact:true});
    const draft='I recommend rejection while the migration overlaps remain. Verify that the conflicting entries have cleared.';
    await summary.fill(draft);
    await publication.getByText(draft,{exact:false}).waitFor();
    await review.getByRole('button',{name:'Copy review Markdown',exact:true}).click();
    const copy=review.getByLabel('Generated Markdown',{exact:true});
    await copy.waitFor();
    const copied=await copy.inputValue();
    const prepare=review.getByRole('button',{name:'Prepare and retain ZIP'});
    await prepare.click();
    await review.getByText(/Package prepared and retained/).waitFor();
    const button=(re)=>review.getByRole('button',{name:re});
    const first=await download(page,button(/Download prepared ZIP/));
    const path=out+'/'+profile+'-merge.zip';
    await writeFile(path,first.bytes);
    const unzip=name=>execFileSync('unzip',['-p',path,name],{maxBuffer:5*1024*1024});
    assert.equal(copied,unzip('review.md').toString());
    const manifest=JSON.parse(unzip('manifest.json'));
    assert.equal(manifest.caseSha256,legacyCase);
    for(const role of ['source','destination']){
      const image=await download(page,button(new RegExp('Download '+role+' subnet registered roster PNG','i')));
      assert.equal(image.name,manifest.rosters[role].image);
      assert.equal(sha(image.bytes),manifest.files[image.name]);
      assert.deepEqual(image.bytes,unzip(image.name));
    }
    await heading.evaluate((el,record)=>new Promise((resolve,reject)=>{
      const open=indexedDB.open('ic-widgets-review-cases-v1',1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const tx=open.result.transaction('rows','readwrite');
        tx.objectStore('rows').put({key:'subnet-operation-package/'+record.caseId+'/'+record.revision,
          revision:record.revision,zip:new Blob([new Uint8Array(record.bytes)],{type:'application/zip'}),bytes:record.bytes.length});
        tx.oncomplete=()=>{open.result.close();resolve();};
        tx.onerror=()=>reject(tx.error);
      };
    }),{caseId:legacyCase,revision:legacyRevision,bytes:[...priorZip]});
    await heading.evaluate(()=>{
      const digest=crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest=async (algorithm,bytes)=>{
        const text=bytes.byteLength<6000?new TextDecoder().decode(bytes):'';
        if(text.includes('"schema": "ic-widgets-subnet-operation-package/1"')&&!window.releaseMergePackage){
          window.blockedMergePackage=true;
          await new Promise(done=>{ window.releaseMergePackage=done; });
        }
        return digest(algorithm,bytes);
      };
    });
    await summary.fill('Qualification deliberately changes the case during package preparation.');
    await prepare.click();
    await review.getByText('Preparing ZIP…',{exact:true}).waitFor();
    const body=editor.locator('body');
    for(let i=0;i<40&&!await body.evaluate(()=>window.blockedMergePackage);i++) await page.waitForTimeout(50);
    assert.equal(await body.evaluate(()=>window.blockedMergePackage),true);
    await pick(145483).click();
    await heading.getByText('#145483',{exact:true}).waitFor();
    assert.equal(await heading.evaluate(el=>el.ownerDocument.activeElement===el),true);
    assert.equal(await review.locator('.subnet-operation-maps').count(),0);
    await body.evaluate(()=>window.releaseMergePackage());
    await pick(145487).click();
    await heading.getByText('#145487',{exact:true}).waitFor();
    assert.match(await summary.inputValue(),/^Qualification deliberately/);
    assert.equal(await button(/Download prepared ZIP/).count(),1);
    assert.equal(await button(/Download earlier ZIP/).count(),1);
    assert.deepEqual((await download(page,button(/Download prepared ZIP/))).bytes,first.bytes);
    assert.deepEqual((await download(page,button(/Download earlier ZIP/))).bytes,priorZip);
    if(profile==='standalone'){
      await page.goto(urlFor('standalone'));
      await page.getByRole('button',{name:'Subnet Split',exact:true}).click();
      await page.getByText('Saved split reviews',{exact:true}).click();
      await page.locator('.split-review').getByLabel('Import portable case JSON').setInputFiles('.local/split-fixtures/technical.json');
      await page.getByText(/Saved split · #145276 · Registry 66961/).waitFor();
      const split=page.locator('.split-review');
      const decision='I recommend rejection until the required preparation order and synchronisation are established.';
      await split.getByLabel('Reviewer summary',{exact:true}).fill(decision);
      const generated=split.getByRole('textbox',{name:'Generated Markdown'});
      const markdown=await generated.inputValue();
      assert.match(markdown,/VOTE\*\*: Pending/);
      assert.ok(markdown.includes(decision));
      await page.evaluate(()=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.qualificationCopied=text;}}});
      });
      await split.getByRole('button',{name:'Copy Markdown',exact:true}).click();
      await page.waitForFunction(()=>typeof window.qualificationCopied==='string');
      assert.equal(await page.evaluate(()=>window.qualificationCopied),markdown);
      const splitArchive=out+'/standalone-split.zip';
      await writeFile(splitArchive,(await download(page,split.getByRole('button',{name:'Download review package',exact:true}))).bytes);
      const entry=(name)=>execFileSync('unzip',['-p',splitArchive,name],{maxBuffer:5*1024*1024});
      assert.equal(entry('review.md').toString(),markdown);
      const splitCase=JSON.parse(entry('manifest.json')).caseSha256;
      await page.getByText('Review library and capture queue',{exact:true}).click();
      const library=page.locator('.saved-reviews');
      await library.getByText('Saved reviews',{exact:true}).click();
      await library.locator(':scope > label > select').selectOption({label:'Split'});
      await library.getByLabel('Select cases for bulk actions').check();
      await library.getByRole('button',{name:'Select visible cases',exact:true}).click();
      await library.getByRole('button',{name:'Prepare selected reviews',exact:true}).click();
      await page.getByText(/packages saved locally/).waitFor();
      const batchPath=out+'/standalone-split-bulk.zip';
      await writeFile(batchPath,(await download(page,library.getByRole('button',{name:'Download completed reviews',exact:true}))).bytes);
      assert.deepEqual(execFileSync('unzip',['-p',batchPath,'proposal-145276/'+splitCase+'/split-review.zip'],
        {maxBuffer:5*1024*1024}),await readFile(splitArchive));
      await writeFile(out+'/publication-parity.json',JSON.stringify({
        family:'Split',vote:'Pending',caseSha256:splitCase,markdownSha256:sha(Buffer.from(markdown)),
        previewAndCopyMatch:true,individualAndBulkZipMatch:true
      },null,2)+'\n');
      await page.goto(urlFor('standalone')+'/firewall');
      await page.getByText('Saved firewall reviews',{exact:true}).click();
      const importFile=page.getByLabel('Import portable case JSON');
      await importFile.setInputFiles('docs/composed-view/firewall-review/evidence/firewall-case-145100.json');
      await page.getByRole('heading',{name:'Proposal #145100',exact:true}).waitFor();
      await page.getByText('Indexed rule changes and complete ordered result',{exact:true}).waitFor();
      const fw=await download(page,page.getByRole('button',{name:/Download.*(ZIP|package)/i}));
      await writeFile(out+'/firewall.zip',fw.bytes);
    }
    assert.deepEqual(errors,[]);
    const excluded = new Set(['https://mdoiw-yaaaa-aaaas-am2ca-cai.icp.net','https://mkndk-oiaaa-aaaas-am2dq-cai.icp.net']);
    assert.deepEqual(unexpected.filter(row=>row.origin!=='https://icp-api.io'
      && !(excluded.has(row.origin)&&row.method==='GET'&&row.path==='/embed')),[]);
    runs.push({profile,width,exactCertifiedFrontend:true,packageSwitchIsolated:true,originalMergeCase:legacyCase,
      pngEntriesMatch:2,legacyZipSha256:sha(priorZip),copyMatchesZip:true,blockedRequests:unexpected});
    await context.close();
  }
} finally {
  await writeFile(out+'/summary.json',JSON.stringify({runs,certs},null,2)+'\n');
  await browser.close();
}
