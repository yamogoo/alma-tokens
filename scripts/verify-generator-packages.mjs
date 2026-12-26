import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const temp=mkdtempSync(join(tmpdir(),'alma-generator-consumer-'));
const consumer=join(temp,'consumer');
mkdirSync(consumer,{recursive:true});
writeFileSync(join(consumer,'package.json'),JSON.stringify({name:'isolated-generator-consumer',private:true,type:'module'}));
for(const name of ['colors','foundations','typography','md3']){
  const folder=join(root,'generators',name),metadata=JSON.parse(readFileSync(join(folder,'package.json'),'utf8'));
  execFileSync('pnpm',['--dir',folder,'pack','--pack-destination',temp],{stdio:'pipe'});
  const archive=join(temp,`alma-tokens-${name}-${metadata.version}.tgz`),target=join(consumer,'node_modules','@alma-tokens',name);
  mkdirSync(target,{recursive:true});
  execFileSync('tar',['-xzf',archive,'-C',target,'--strip-components=1']);
}
// The color and MD3 generators share the upstream Material color utility dependency.
const materialRoot=join(consumer,'node_modules','@material');mkdirSync(materialRoot,{recursive:true});
symlinkSync(resolve(root,'generators/colors/node_modules/@material/material-color-utilities'),join(materialRoot,'material-color-utilities'),'dir');
const program=`
import assert from 'node:assert/strict';
import {createColorRuntime,colorEngineVersion} from '@alma-tokens/colors/runtime';
const runtime=createColorRuntime({manifest:{schemaVersion:1,engineVersion:colorEngineVersion,gamut:'srgb',prefix:'test',
  seeds:{source:{name:'source',hex:'#000000',algorithm:'oklch'}},
  roles:{brand:{seedId:'source',stops:[{step:500,hex:'#000000',sourceRef:'source/500',alphaByte:32,
    variable:'--test-color-role-brand-500',alphaVariable:'--test-color-alpha-brand-500'}]}}}});
runtime.set('brand','#8B5CF6');
assert.equal(runtime.getScale('brand').alpha[500],'#8B5CF620');
runtime.destroy();
import {createColorConfig,generateColors} from '@alma-tokens/colors';
import {createFoundationSystemConfig,generateFoundations} from '@alma-tokens/foundations';
import {createTypographyConfig,generateTypography} from '@alma-tokens/typography';
import {generateMaterialTheme,materialThemeToDtcg} from '@alma-tokens/md3';
assert(generateColors(createColorConfig()).length>10);
assert(generateColors(createColorConfig({profile:'hct'})).some(token=>token.step===500&&token.hex==='#6750A4'));
assert.equal(generateFoundations(createFoundationSystemConfig()).find(t=>t.name==='sizing/9').value,56);
const desktop=generateFoundations(createFoundationSystemConfig({profile:'desktop'}));
assert.equal(desktop.find(t=>t.name==='sizing/3').value,12);
assert.equal(desktop.find(t=>t.name==='sizing/4').value,16);
assert.deepEqual(generateTypography(createTypographyConfig()).filter(row=>row.role==='subhead').map(row=>row.size),['sm']);
const theme=generateMaterialTheme();
assert.equal(theme.schemes.light.primary,'#65558f');
assert.equal(materialThemeToDtcg(theme).md.sys.color.primary.$type,'color');
console.log('Packed generators: runtime imports passed in an isolated consumer.');
`;
writeFileSync(join(consumer,'runtime.mjs'),program);
execFileSync(process.execPath,[join(consumer,'runtime.mjs')],{cwd:consumer,stdio:'inherit'});
writeFileSync(join(consumer,'types.mts'),`
import {createColorConfig,generateColors} from '@alma-tokens/colors';
import {createFoundationSystemConfig,generateFoundations} from '@alma-tokens/foundations';
import {createTypographyConfig,generateTypography} from '@alma-tokens/typography';
import {generateMaterialTheme,materialThemeToDtcg, type MaterialTheme} from '@alma-tokens/md3';
import {createColorRuntime,type ColorManifest} from '@alma-tokens/colors/runtime';
declare const manifest: ColorManifest;
const runtime=createColorRuntime({manifest,target:document.documentElement});
runtime.set('brand','#8B5CF6',{algorithm:'hct'});
const colors=generateColors(createColorConfig({profile:'hct'}));
const foundations=generateFoundations(createFoundationSystemConfig());
const typography=generateTypography(createTypographyConfig());
const theme:MaterialTheme=generateMaterialTheme({sourceColor:'#123456'});
const tokens=materialThemeToDtcg(theme,'dark');
`);
execFileSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext',join(consumer,'types.mts')],{cwd:consumer,stdio:'inherit'});
console.log(`Packed generators: TypeScript declarations passed. Artifacts: ${temp}`);

const compiler=join(root,'packages/core/compiler');
execFileSync('pnpm',['--dir',compiler,'build'],{stdio:'inherit'});
for (const dir of ['packages/core/tokens','packages/tokens','packages/core/compiler']) {
  const folder=join(root,dir);
  const {name,version}=JSON.parse(readFileSync(join(folder,'package.json')));
  execFileSync('pnpm',['--dir',folder,'pack','--pack-destination',temp],{stdio:'pipe'});
  const target=join(consumer,'node_modules',name);
  mkdirSync(target,{recursive:true});
  execFileSync('tar',['-xzf',join(temp,name.slice(1).replace('/','-')+'-'+version+'.tgz'),'-C',target,'--strip-components=1']);
}
writeFileSync(join(consumer,'headless.mjs'),`
import assert from 'node:assert/strict';
import * as api from '@alma-tokens/compiler';
const config=api.normalizeEditorConfig(api.defaultConfig());
const {generated}=api.buildTheme(config,'light');
const product=api.emptyProduct();
const rules=api.productRules(config,generated,product);
assert(rules.recipes.Button);
assert(api.CONCRETE_COMPONENTS.length);
product.definitions.sample=api.definition('sample','Sample',[{id:'root',name:'Root',component:'text',label:'Example'}]);
const ctx={catalog:{text:{name:'Text',group:'Content',axes:{},outlets:{},required:[]}},dimensions:{},variants:{}};
assert.deepEqual(api.validateComposition(product,ctx),[]);
assert.deepEqual(api.resolveComponent(product,ctx,'sample').issues,[]);
const registry=api.readRegistry(config);
const opts={prefix:'alma'};
assert(registry.tokens.length && registry.tokens[0].metadata.id);
assert(Object.keys(api.resolvePackage(api.prepareRegistry(registry,opts))).length);
assert(api.webFiles(registry,opts)['alma.css'].includes('--alma-'));
assert(JSON.parse(api.exportComponentRecipes(config)).recipes.length);
assert(api.compositionDocumentation(config).includes('# Component recipes'));
console.log('Packed compiler passed with Core',registry.coreVersion);
`);
execFileSync(process.execPath,[join(consumer,'headless.mjs')],{cwd:consumer,stdio:'inherit'});
