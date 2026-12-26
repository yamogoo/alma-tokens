import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import test from 'node:test';
import * as sass from 'sass';
import {publicName} from '@alma-tokens/core-tokens/public-naming';
import {buildProfile,readProfile} from '../scripts/runtimeProfile.mjs';

const tokenRoot = fileURLToPath(new URL('..', import.meta.url));
const vueRoot = fileURLToPath(new URL('../../ds-vue/src', import.meta.url));
const prefixModule = path.join(tokenRoot, 'scss/prefix').replace(/\\/g, '/');
const profileSource = path.join(tokenRoot, 'scss/runtime/vueProfile.scss');

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? sources(filename) : /\.(scss|vue|ts)$/.test(filename) ? [filename] : [];
  });
}

const filenames = sources(vueRoot);
const source = filenames.map(filename => readFileSync(filename, 'utf8')).join('\n');
const logger = { warn() {}, debug() {} };

function compile(style, filename, prefix) {
  const configuration = `@use "${prefixModule}" with ($prefix: "${prefix}");\n`;
  return sass.compileString(configuration + style, { url: pathToFileURL(filename), logger }).css;
}

function runtimeStyles(prefix) {
  return filenames.flatMap(filename => {
    const contents = readFileSync(filename, 'utf8');
    if (filename.endsWith('.scss')) return [compile(contents, filename, prefix)];
    if (filename.endsWith('.vue')) {
      return [...contents.matchAll(/<style\b[^>]*lang=["']scss["'][^>]*(?<!\/)>([\s\S]*?)<\/style>/g)]
        .filter(([match]) => !match.slice(0, match.indexOf('>')).includes('src='))
        .map(([, style]) => compile(style, filename, prefix));
    }
    return [];
  }).join('\n');
}

function verifyReferences(css, prefix) {
  const definitions = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1]));
  const runtimeSource = source.replaceAll('${dsPrefix}', prefix);
  const pattern = new RegExp(`var\\(\\s*(--${prefix}-(?:theme|profile|color|component|typography|opacity|sizing|zindex|motion)-[\\w-]+)(?=[\\s,)])`, 'g');
  const references = new Set([...(css + '\n' + runtimeSource).matchAll(pattern)].map(match => match[1]));
  for (const reference of references) assert.ok(definitions.has(reference), `Unresolved ${reference}`);
}

test('runtime profile CSS is generated from the configured SCSS prefix', () => {
  const profile = readFileSync(new URL('../css/alma.css', import.meta.url), 'utf8');
  assert.equal(profile, buildProfile('alma'));
  assert.deepEqual([...sass.compile(profileSource, { logger }).css.matchAll(/--[\w-]+:[^;]+;/g)].map(m=>m[0]), [...profile.matchAll(/--[\w-]+:[^;]+;/g)].map(m=>m[0]));
  assert.match(profile, /\[data-theme=["']?light["']?\]/);
  assert.match(profile, /\[data-theme=["']?dark["']?\]/);
  assert.match(profile, /--alma-color-surface-info-transparent-low-disabled-border:/);
  assert.match(profile, /--alma-sizing-archetype-control-md-height:/);
  assert.match(profile, /--alma-sizing-archetype-elevation-low-depth:\s*var\(--alma-sizing-elevation-1\)/);
  assert.match(profile, /--alma-sizing-archetype-elevation-medium-depth:\s*var\(--alma-sizing-elevation-2\)/);
  assert.match(profile, /--alma-sizing-archetype-elevation-high-depth:\s*var\(--alma-sizing-elevation-4\)/);
  for (const level of ['low', 'medium', 'high']) {
    assert.ok(profile.includes(`--alma-opacity-elevation-${level}-background: var(--alma-opacity-alpha-24);`));
    assert.ok(profile.includes(`/ var(--alma-opacity-elevation-${level}-background))`));
  }
  assert.doesNotMatch(profile, /-archetypes-/);
  assert.doesNotMatch(profile, /(?:archetype-interactive|color-interactive-|opacity-interactive|action-light)/);
  assert.doesNotMatch(profile, /--alma-color-(?:bg|fg|border|icon)-/);
  assert.match(profile, /--alma-color-palette-blue-500: oklch\(/);
  assert.match(profile, /oklch\(from var\(--alma-color-/);
  assert.doesNotMatch(profile, /--alma-color-[\w-]+: #[\da-f]{6}/i);
  assert.match(profile, /--alma-opacity-surface-transparent-default-background:\s*var\(--alma-opacity-alpha-8\)/);
  assert.match(profile, /--alma-opacity-surface-transparent-default-border:\s*var\(--alma-opacity-alpha-100\)/);
});

test('runtime palettes and role aliases share every tone stop and true extrema', () => {
  const profile=readFileSync(new URL('../css/alma.css', import.meta.url), 'utf8');
  const groups=new Map();
  for(const [,family,step,value] of profile.matchAll(/--alma-color-(palette-[a-z0-9-]+|role-[a-z0-9-]+)-(\d+):\s*([^;]+);/g)){
    const tones=groups.get(family)??new Map();
    tones.set(Number(step),value);
    groups.set(family,tones);
  }
  const shared=[...groups.values()][0];
  const steps=[...shared.keys()].sort((a,b)=>a-b);
  for(const edge of [0,25,975,1000])assert.ok(steps.includes(edge));
  for(const [family,tones] of groups){
    assert.deepEqual([...tones.keys()].sort((a,b)=>a-b),steps,family);
    if(family.startsWith('palette-')){
      assert.equal(tones.get(0),'oklch(1 0 0)',family);
      assert.equal(tones.get(1000),'oklch(0 0 0)',family);
    }else{
      for(const edge of [0,1000])assert.match(tones.get(edge),new RegExp(`^var\\(--alma-color-palette-[a-z0-9-]+-${edge}\\)$`),family);
    }
  }
});

test('runtime semantic and recipe values reference Foundation instead of literals', () => {
  const authored = readFileSync(new URL('../scss/runtime/vueProfile.source.scss', import.meta.url), 'utf8');
  const declarations = [...authored.matchAll(/--#\{\$prefix\}-([\w-]+):\s*([^;]+);/g)];
  const primitiveSizing = /^sizing-(?:size|spacing|radius|strokewidth|breakpoint|container|elevation)-/;
  const dimensionLiteral = /(?<![\w-])-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|vh|vw|ms|s|deg)\b/;
  const colorLiteral = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*\d/i;
  for (const [, name, value] of declarations) {
    if (name.startsWith('sizing-') && !primitiveSizing.test(name)) {
      assert.match(value, /var\(--#\{\$prefix\}-sizing-/, name);
      assert.doesNotMatch(value, dimensionLiteral, name);
    }
    if (name.startsWith('color-') && !name.startsWith('color-palette-')) {
      assert.match(value, /var\(--#\{\$prefix\}-color-/, name);
      assert.doesNotMatch(value, colorLiteral, name);
    }
    if (/^typography-(?:input|tab)-/.test(name)) {
      assert.match(value, /var\(--#\{\$prefix\}-typography-|type\.\$/, name);
    }
    if (name.startsWith('opacity-surface-')) {
      assert.match(value, /var\(--#\{\$prefix\}-opacity-alpha-/, name);
    }
  }
});

test('runtime Surface declares all canonical facets in both appearances', () => {
  const profile=readFileSync(new URL('../css/alma.css',import.meta.url),'utf8');
  const expected=new Set();
  for(const intent of ['neutral','neutralInverse','accent','action','danger','success','warning','info'])
    for(const treatment of ['solid','subtle','transparent','outline'])
      for(const prominence of treatment==='outline'?['low','high']:['low','medium','high'])
        for(const state of ['default','hover','pressed','focused','selected','disabled'])
          for(const channel of ['background','foreground','border'])
            expected.add("--"+publicName({id:"surface",family:"appearance",category:"color",owner:"surface",archetype:"surface",intent,treatment,prominence,state,property:channel},{prefix:"alma"}).replaceAll(".","-"));
  const scopes=readProfile(profile);
  const shared=scopes.get(':root, [data-theme="light"], [data-theme="dark"]');
  for(const mode of ['light','dark']){
    const specific=scopes.get(mode==='light'?':root, [data-theme="light"]':'[data-theme="dark"]');
    const declarations=[...new Map([...shared,...specific]).keys()].filter(name=>/^--alma-color-surface-.*-(?:bg|fg|border)$/.test(name));
    assert.equal(expected.size,1296+8*2*6*3);
    assert.deepEqual(new Set(declarations),expected);
  }
});

for (const prefix of ['alma', 'custom-ds']) {
  test(`Vue runtime profile and component styles resolve references with the ${prefix} prefix`, () => {
    const css = runtimeStyles(prefix);
    verifyReferences(css, prefix);
    assert.match(css, new RegExp(`\\.${prefix}-button\\[data-button-contract`));
    assert.match(css, new RegExp(`--${prefix}-button-surface-background:`));
    assert.match(css, new RegExp(`\\.${prefix}-input\\[`));
    assert.doesNotMatch(source, /(?:from\s*|@import\s*)['"][^'"]*ds-vue-legacy/);
    assert.doesNotMatch(css, /--(?:ds-|alma-adapter-figma-)/);
    if (prefix !== 'alma') assert.doesNotMatch(css, /(?:--|\.)alma-/);
  });
}
