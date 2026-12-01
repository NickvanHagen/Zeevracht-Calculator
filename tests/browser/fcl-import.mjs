import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:39101';
process.env.VITE_SUPABASE_ANON_KEY = 'test-key';
const server = await createServer({server:{host:'127.0.0.1',port:39100,strictPort:true},logLevel:'error'});
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
  const page = await browser.newPage();
  page.on('pageerror',err=>console.error('page',err.message));
  page.on('console',msg=>{if(msg.type()==='warn') console.log(msg.text())});
  page.on('dialog',async dialog=>{console.log(dialog.message());await dialog.dismiss()});
  await page.setRequestInterception(true);
  let saved;
  const rates=[{carrier:'MEDU',container_type:'20ft',port:'NLRTM',amount:42}];
  const pdfRequests = [];
  page.on('request', async req => {
    const url = new URL(req.url());
    if(url.pathname === '/api/generate-lcl-quote-pdf'){
      pdfRequests.push(JSON.parse(await req.fetchPostData())); return req.respond({status:503,body:''});
    }
    if(url.port !== '39101') return req.continue();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,GET,PATCH,OPTIONS'};
    if(req.method()==='OPTIONS')return req.respond({status:204,headers});
    let response=[];
    if(url.pathname.endsWith('/fcl_thc_rates')){
      if(req.method()==='POST')rates.unshift(JSON.parse(req.postData()));
      response=rates;
    }
    if(url.pathname.endsWith('/save_quote')){saved=JSON.parse(req.postData());response=[{id:'test',quote_number:'TEST'}];}
    return req.respond({status:200,headers,contentType:'application/json',body:JSON.stringify(response)});
  });
  await page.goto('http://127.0.0.1:39100');
  await page.evaluate(async()=>{
    const React=(await import('/node_modules/.vite/deps/react.js')).default;
    const {createRoot}=await import('/node_modules/.vite/deps/react-dom_client.js').then(m=>m.default);
    const {FclPage}=await import('/src/pages/FclPage.tsx');
    const {ThcSettings}=await import('/src/components/ThcSettings.tsx');
    const root=createRoot(document.body.appendChild(document.createElement('main')));
    document.querySelector('#root').style.display='none';
    window.showQuote=q=>root.render(React.createElement(FclPage,{direction:'import',newCalculationToken:0,openedQuote:q}));
    window.settings=()=>root.render(React.createElement(ThcSettings));
    window.showQuote();
    window.testPdfs=[];
    window.open=()=>({document:{body:{},images:[],open(){},close(){},write(html){window.testPdfs.push(html)}},focus(){},print(){},location:{href:''}});
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=blob=>{if(blob.type==='application/pdf')window.testPdfs.push(blob);return create(blob)};
  });
  await page.waitForSelector('[name=customerName]');
  const set=async(name,value)=>page.$eval('[name='+name+']',(el,v)=>{
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v);
    el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
  },value);
  const val=name=>page.$eval('[name='+name+']',el=>el.value);
  assert.equal(await val('loadingPlace'),''); assert.equal(await val('unloadingPlace'),'Rotterdam');
  for(const [k,v] of Object.entries({customerName:'Test',validity:'2027-01-01',city:'Alblasserdam',oceanFreight:'100',thcCarrier:'MEDU',marginPercentage:'10'}))await set(k,v);
  assert.equal(await page.$('[name=quantity]'),null);
  assert.deepEqual(await page.$$eval('.result-section:first-child .summary-row span',els=>els.slice(0,2).map(el=>el.textContent)),['Zeevracht','THC']);
  assert.doesNotMatch(await page.$eval('.result-top-summary',el=>el.textContent),/THC|Zeevracht/);
  await page.click('[name=customsImport]');
  await page.click('.result-primary-actions button');
  await page.waitForFunction(()=>document.querySelector('.quote-save-message')?.textContent.includes('opgeslagen'));
  const costs=saved.p_payload.costs;
  assert.equal(costs.seaTotal,142);
  assert.equal(costs.customsTotal,48.25);
  assert.equal(saved.p_purchase_price,costs.seaTotal+costs.roadTotal+costs.customsTotal);
  assert.ok(Math.abs(saved.p_sales_price-saved.p_purchase_price*1.1)<0.00001);
  const quote={mode:'fcl',direction:'import',id:'test',quoteNumber:'TEST',status:'Concept',customerName:'Test',
    customerReference:'',tffReference:'',loadingPlace:'',unloadingPlace:'Rotterdam',incoterms:'FOB',validity:'2027-01-01',payload:saved.p_payload};
  quote.payload.formState.importDetails={quantity:'2'};
  await page.evaluate(q=>window.showQuote(q),quote);
  for(const i of [2,3]){
    await page.click('.result-primary-actions button:nth-child('+i+')');
    await page.waitForFunction(n=>window.testPdfs.length>=n,{polling:100},i-1);
  }
  assert.deepEqual(pdfRequests.map(x=>x.language),['nl','en']);
  assert.ok(pdfRequests.every(x=>x.shipmentLines[0].quantity==='2'));
  delete quote.payload.formState.importDetails;
  quote.payload.formState.quoteDetails.loadingPlace='Historische haven';
  await page.evaluate(q=>window.showQuote(q),quote);
  await page.waitForFunction(()=>document.querySelector('[name=loadingPlace]').value==='Historische haven');
  assert.equal(await val('loadingPlace'),'Historische haven');
  await page.setViewport({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');
  await page.evaluate(()=>window.settings());
  await page.click('main details summary');
  await page.type('main details input:not([type])','Rotterdam');
  await page.$eval('main details input[type=number]',el=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'51');
    el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.click('main details button');
  await page.waitForFunction(()=>document.querySelector('main details [role=status]')?.textContent.includes('opgeslagen'));
  assert.equal(rates[0].amount,51);assert.equal(rates[0].port,'NLRTM');
  console.log('Import UI, THC, multi-container totals, save/restore, legacy quote and both PDF fallbacks passed');
} finally {await browser?.close(); await server.close();}
