const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const analytics = fs.readFileSync(path.join(__dirname, '../analytics.js'), 'utf8');
const request = fs.readFileSync(path.join(__dirname, '../request-form.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function scenario({choice='1', response={http:true,json:{ok:true}}, pending=false, fallback=false, pagePath='/'}={}){
  // Only mocks. Scripts are recorded, never loaded. Fetch never accesses network.
  let cookieChoice=choice,storageThrows=false, resolveRequest;
  const no=()=>{}, windowListeners={},docListeners={}, ymCalls=[],scripts=[],payloads=[], widgets=[];
  const location=new URL('https://fluidica.invalid'+pagePath+'?junk=synthetic-test-query#request');
  const elements={name:{value:'Synthetic Name',focus:no},contact:{value:'tester@example.invalid',focus:no},
    task:{value:'Synthetic Task'},website:{value:''}};
  const consent={checked:true,addEventListener:no},submit={};
  const status={querySelector:()=>null,appendChild:no};
  const form={elements,parentNode:{},querySelector:s=>({'#rf-consent':consent,'#form-submit-button':submit,'.rf-status':status}[s]),
    getAttribute:()=> 'mock-public-sitekey',insertBefore:no,addEventListener:(n,fn)=>{form[n]=fn}};
  const api={
    render:(_el,opt)=>{const i=widgets.length;widgets.push({opt,events:{}});return i;},
    subscribe:(i,e,f)=>{widgets[i].events[e]=f;},execute:no,destroy:no
  };
  const doc={
    scripts:[],referrer:'https://source.invalid/path?private=synthetic',
    createElement:()=>({appendChild:no,remove:no}),createTextNode:()=>({}),
    head:{appendChild:el=>scripts.push(el)},getElementsByTagName:()=>[{parentNode:{insertBefore:el=>scripts.push(el)}}],
    getElementById:()=>form,
    addEventListener:(n,fn)=>(docListeners[n]??=[]).push(fn),
    dispatchEvent:(ev)=>{for(const fn of docListeners[ev.type]||[])fn(ev)}
  };
  const win={location,smartCaptcha:api,ym:(...args)=>ymCalls.push(args),
    addEventListener:(n,fn)=>(windowListeners[n]??=[]).push(fn)};
  const x={
    window:win,document:doc,location,URL,URLSearchParams,Date,
    localStorage:{getItem:()=>{if(storageThrows)throw new Error('storage unavailable');return cookieChoice;}},
    CustomEvent:class {constructor(type,opts){this.type=type;this.detail=opts.detail;}},
    setTimeout:()=>0,clearTimeout:no,
    fetch(_,init){
      payloads.push(JSON.parse(init.body));
      if(pending)return new Promise(r=>resolveRequest=r);
      return Promise.resolve({ok:response.http,json:()=>Promise.resolve(response.json)});
    }
  };
  vm.runInNewContext(analytics,x);
  vm.runInNewContext(fallback?request.replace(/var ENDPOINT = '[^']*';/,"var ENDPOINT = '';"):request,x);
  return {ymCalls,scripts,payloads,widgets,status,elements,submit,
    goals:()=>ymCalls.filter(x=>x[1]==='reachGoal'),
    choice:v=>{cookieChoice=v}, storageFailure:()=>{storageThrows=true},
    emitConsent:()=>{for(const fn of windowListeners['fluidica-consent']||[])fn({type:'fluidica-consent'})},
    emitForm:detail=>doc.dispatchEvent({type:'fluidica-goal',detail}),
    clickGoal:({href='mailto:info@example.invalid',label='',scroll=null,article=false}={})=>{
      const attrs={'href':href,'aria-label':label,'data-scroll':scroll};
      const link={getAttribute:n=>attrs[n],hasAttribute:n=>attrs[n]!=null,closest:n=>n==='article'&&article?{}:null};
      doc.dispatchEvent({type:'click',target:{closest:()=>link}});
    },
    submitForm:()=>form.submit({preventDefault:no}),
    finish:()=>resolveRequest({ok:response.http,json:()=>Promise.resolve(response.json)})
  };
}
function successArgs(h){assert.deepEqual(h.goals(),[[114166129,'reachGoal','form_submit']]);}
async function send(h,token='mock-token'){
  h.submitForm();await tick();h.widgets.at(-1).opt.callback(token);await tick();
}

test('accepted consent + single API-confirmed lead makes exactly one existing goal without payload or referrer',async()=>{
  const h=scenario();await send(h);
  successArgs(h);assert.equal(h.payloads.length,1);assert.equal(h.payloads[0]['smart-token'],'mock-token');
  assert(!JSON.stringify(h.goals()).includes('synthetic'));assert.equal(h.scripts.length,1);
  h.widgets[0].opt.callback('duplicate');await tick();
  successArgs(h);
});
test('missing analytics consent causes no load and no goal even when a form is accepted',async()=>{
  const h=scenario({choice:null});await send(h);
  assert.equal(h.payloads.length,1);assert.equal(h.scripts.length,0);assert.deepEqual(h.ymCalls,[]);
});
test('revocation while server response is pending suppresses the lead goal but not submission',async()=>{
  const h=scenario({pending:true});h.submitForm();await tick();h.widgets[0].opt.callback('mock-token');await tick();
  assert.equal(h.payloads.length,1);h.choice(null);h.finish();await tick();
  assert.deepEqual(h.goals(),[]);assert.equal(h.scripts.length,1);
});
test('storage errors fail closed for custom goals after initial tag loading',()=>{
  const h=scenario();h.storageFailure();h.emitForm('form_submit');h.clickGoal();assert.deepEqual(h.goals(),[]);
});
test('premature consent event does not load tag; later acceptance is effective, reaccept does not re-init',()=>{
  const h=scenario({choice:null});h.emitConsent();assert.equal(h.scripts.length,0);
  h.choice('1');h.emitConsent();assert.equal(h.scripts.length,1);
  h.choice(null);h.emitForm('form_submit');h.clickGoal();assert.deepEqual(h.goals(),[]);
  h.choice('1');h.emitConsent();h.emitForm('click_email');assert.equal(h.scripts.length,1);
  assert.deepEqual(h.goals(),[[114166129,'reachGoal','click_email']]);
});
test('only known fixed form events are forwarded; unknown strings and objects are ignored',()=>{
  const h=scenario();h.emitForm({contact:'synthetic'});h.emitForm('synthetic-contact@example.invalid');
  h.emitForm('');h.emitForm('form_submit');successArgs(h);
});
test('CAPTCHA errors, HTTP failure and malformed success never register a conversion',async()=>{
  for(const response of [{http:false,json:{ok:false,error:'captcha_invalid'}},{http:false,json:{ok:false,error:'captcha_required'}},
    {http:false,json:{ok:false,error:'captcha_unavailable'}},{http:true,json:{ok:false}},{http:false,json:{ok:true}},
    {http:true,json:null},{http:true,json:{ok:'true'}}]){
    const h=scenario({response});await send(h);
    assert.equal(h.payloads.length,1);assert.deepEqual(h.goals(),[]);
    assert.equal(h.elements.task.value,'Synthetic Task');assert.equal(h.submit.disabled,false);
  }
});
test('mailto fallback remains a separate click goal and never a lead or POST',async()=>{
  const h=scenario({fallback:true});h.submitForm();await tick();
  assert.deepEqual(h.goals(),[[114166129,'reachGoal','click_email']]);assert.deepEqual(h.payloads,[]);
  const noConsent=scenario({fallback:true,choice:null});noConsent.submitForm();await tick();
  assert.deepEqual(noConsent.goals(),[]);assert.deepEqual(noConsent.payloads,[]);
});


test('all established navigation/click goals still work outside the form bridge and stop on revocation',()=>{
  const h=scenario();
  const paths=[
    [{href:'tel:+70000000000'},'click_phone'],
    [{href:'https://t.me/example'},'click_telegram'],
    [{href:'tel:+70000000000',label:'MAX'},'click_max'],
    [{href:'/?product=sample#request'},'click_write_us'],
    [{href:'javascript:void(0)',scroll:'contact'},'click_write_us'],
    [{href:null,scroll:'request'},'click_write_us'],
    ...['/devices/', '/pumps/syringe/', '/pumps/peristaltic/', '/microscopes/', '/stations/', '/kits/', '/consumables/', '/chips/'].map(href=>[{href},'go_catalog']),
    [{href:'javascript:void(0)',scroll:'catalog'},'go_catalog'],
    [{href:'/#catalog'},'go_catalog'],
    [{href:'#catalog',scroll:'catalog'},'go_catalog'],
    [{href:'mailto:info@example.invalid'},'click_email']
  ];
  for(const [link] of paths)h.clickGoal(link);
  const expected=paths.map(([,goal])=>[114166129,'reachGoal',goal]);
  assert.deepEqual(h.goals(),expected);
  assert.equal(h.payloads.length,0);
  h.clickGoal({href:'https://unrelated.invalid/stations/'});
  h.clickGoal({href:'https://unrelated.invalid/#catalog'});
  h.clickGoal({href:'/?junk=synthetic#catalog'});
  assert.deepEqual(h.goals(),expected);
  h.choice(null);
  for(const [link] of paths)h.clickGoal(link);
  assert.deepEqual(h.goals(),expected);
  h.choice('1');
  h.clickGoal({href:'tel:+70000000000'});
  assert.deepEqual(h.goals(),expected.concat([[114166129,'reachGoal','click_phone']]));
});

test('blog_go_catalog is preserved only for catalogue links inside articles, not ordinary navigation',()=>{
  const h=scenario({pagePath:'/blog/mock/'});
  h.clickGoal({href:'/stations/',article:true});
  h.clickGoal({href:'/pumps/syringe/',article:true});
  h.clickGoal({href:'/devices/',article:false});
  h.clickGoal({href:'tel:+70000000000',article:true});
  assert.deepEqual(h.goals(),[
    [114166129,'reachGoal','blog_go_catalog'],[114166129,'reachGoal','blog_go_catalog'],
    [114166129,'reachGoal','go_catalog'],[114166129,'reachGoal','click_phone']
  ]);
  h.choice(null);h.clickGoal({href:'/stations/',article:true});
  assert.equal(h.goals().length,4);assert.equal(h.payloads.length,0);
});
