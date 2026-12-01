import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import handler from '../api/generate-lcl-quote-pdf.mjs';

const output = 'output/pdf';
const scratch = 'tmp/pdfs';
await mkdir(output,{recursive:true});
await mkdir(scratch,{recursive:true});
const logoDataUrl = 'data:image/png;base64,'+(await readFile('src/assets/tff-logo.png')).toString('base64');
async function generate(mode,direction,language,stress=false) {
  const en=language==='en';
  const pallet={quantity:'3',type:'europallet',lengthCm:'120',widthCm:'80',heightCm:'100',weightPerItemKg:'300'};
  const rows=stress?Array.from({length:64},()=>pallet):[pallet,{...pallet,quantity:'1',type:'blokpallet',widthCm:'100'}];
  const body={mode,direction,language,logoDataUrl,quoteNumber:'QA-2026-001',quoteDate:'2026-12-01',
    details:{customerName:stress?'QA Logistics '.repeat(15):'QA Logistics B.V.',customerReference:'',tffReference:'QA-001',
      incoterms:'FCA',loadingPlace:direction==='import'?'Singapore':'Rotterdam',unloadingPlace:direction==='import'?'Rotterdam':'Singapore',
      loadingAddress:'',unloadingAddress:stress?'Business park '.repeat(25):'',route:'',note:'INTERNAL-ONLY',
      customerDescription:stress?'Project cargo '.repeat(90):'',validity:'2026-12-31'},
    loadMeters:'SECRET-RATE',palletLines:mode==='lcl'?rows:[],shipmentLines:mode==='fcl'?[{quantity:'2',type:'40ft',dimensions:'INTERNAL-DISTANCE',weightPerItem:'18 ton of meer'}]:[],
    services:{freight:true,thc:mode==='fcl',customs:direction==='import',road:true},
    saleLines:stress?Array.from({length:20},(_,i)=>({description:'Service '+(i+1),quantity:'1',unitPrice:'EUR 50.00',total:'EUR 50.00'})):undefined,
    salesPrice:stress?'EUR 1,000.00':en?'EUR 2,450.75':'EUR 2.450,75'};
  let bytes;
  const res={setHeader(){},end(data){bytes=data}};
  await handler({method:'POST',body},res);
  assert.equal(res.statusCode,200,String(bytes).slice(0,200));
  const name=[mode,direction,language].join('-');
  const file=stress?scratch+'/pagination.pdf':output+'/'+name+'.pdf';
  await writeFile(file,bytes);
  const info=execFileSync('pdfinfo',[file],{encoding:'utf8'});
  const pages=Number(info.match(/Pages:\s+(\d+)/)[1]);
  assert.ok(stress?pages>1:pages===1,name+' pages: '+pages);
  execFileSync('pdftoppm',['-scale-to','800','-png',file,scratch+'/'+(stress?'pagination':name)]);
  console.log(file,pages+' page(s)');
}
for(const mode of ['fcl','lcl']) for(const direction of ['import','export']) for(const lang of ['nl','en']) await generate(mode,direction,lang);
await generate('lcl','import','en',true);
