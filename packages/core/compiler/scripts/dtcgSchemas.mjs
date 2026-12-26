import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {URL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
const require=createRequire(import.meta.url),Ajv=require('ajv'),standalone=require('ajv/dist/standalone').default;
const read=name=>JSON.parse(readFileSync(new URL(`../src/schemas/dtcg-2025.10/${name}.json`,import.meta.url),'utf8'));
const format=read('format'),resolver=read('resolver'),resources=new Map();
function collect(value){
 if(Array.isArray(value))return value.map(collect);
 if(!value||typeof value!=='object')return value;
 const result={};
 for(const [key,v]of Object.entries(value)){
  if(key==='definitions')result[key]=Object.fromEntries(Object.entries(v).filter(([,s])=>{if(s&&typeof s==='object'&&typeof s.$id==='string'){collect(s);return false;}return true;}).map(([k,s])=>[k,collect(s)]));
  else result[key]=collect(v);
 }
 if(typeof result.$id==='string'&&!resources.has(result.$id))resources.set(result.$id,result);
 return result;
}
collect(format);collect(resolver);
const ajv=new Ajv({strict:false,strictNumbers:true,allErrors:false,validateFormats:false,code:{source:true,esm:true}});
for(const schema of resources.values())ajv.addSchema(schema);
const generated='/* eslint-disable */\n// Generated from vendored official DTCG 2025.10 schemas by scripts/dtcgSchemas.mjs; lint the generator, not Ajv output.\n'+standalone(ajv,{validateFormat:format.$id,validateResolver:resolver.$id})+'\n';
const output=new URL('../src/editor/dtcg/schemaValidators.js',import.meta.url);
if(process.argv.includes('--check')){if(readFileSync(output,'utf8')!==generated)throw new Error('DTCG schema validators are stale; run npm run dtcg:schemas.');}
else writeFileSync(output,generated);
console.log(`DTCG schema validators ${process.argv.includes('--check')?'checked':'generated'}: ${fileURLToPath(output)}`);
