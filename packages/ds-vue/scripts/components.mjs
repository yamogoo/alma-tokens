import {behaviorAdapters} from './behaviorAdapters.mjs'
import { brandFullNames } from 'alma-brands'
import { compositions } from '@alma-tokens/tokens/compositions'
import { materialContract } from '@alma-tokens/tokens/materials'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { axes, builtins } from '../src/contracts/visual.ts'
import {profileRecipes,selectStyles} from './recipeProfile.mjs'
import { componentStyles } from './componentStyles.mjs'
import { composition, examples, catalog } from './composition.mjs'

const read = file => readFileSync(file, 'utf8')
const unique = items => [...new Set(items)].sort()
// The package's runtime manifest points at dist/icons. Use the public Vue
// exports instead, keeping the artwork out of the initial application bundle.
const logoFile = 'src/contracts/brandLogos.ts'
const loaders = brandFullNames.map(id => {
  const name = id.replace(/(^|_)(.)/g, (_, prefix, c) => c.toUpperCase())
  const path = 'alma-brands/vue/icons/' + name
  if (!existsSync(new URL(import.meta.resolve(path)))) throw Error('Missing Vue logo ' + id)
  return `  ${id}: () => import('${path}'),`
})
const registry = [
  '// Generated from alma-brands by pnpm components:generate.',
  'export const brandLogos = {', ...loaders, '} as const', '',
].join('\n')
if (process.argv.includes('--check')) {
  if (read(logoFile) !== registry) throw Error('Stale brand logos. Run pnpm components:generate.')
} else writeFileSync(logoFile, registry)

const index = read('src/index.ts')
const files = new Map()
for (const [, names, path] of index.matchAll(/export \{\s*([^}\n]+?)\s*\} from ['"]\.\/(components\/[^'"]+)['"]/g)) {
  for (const item of names.split(',')) {
    const name=item.trim().replace(/^default as /,'')
    if(/^[A-Z]\w*$/.test(name))files.set(name,'src/' + path + (path.endsWith('.vue') ? '' : '.ts'))
  }
}
files.set('MenuItem', 'src/' + index.match(/import MenuItemComponent from '.\/(.+)'/)[1])
const { usages, gaps, profile, rules } = componentStyles()
const triggerFile = 'src/styles/recipes/_selectTrigger.scss'
const trigger = selectStyles(profile)
if (process.argv.includes('--check')) {
  if (read(triggerFile)!==trigger) throw Error('Stale Select trigger. Run pnpm components:generate.')
} else writeFileSync(triggerFile,trigger)
if (gaps.length) throw Error('Unresolved component styles. Run pnpm test:coverage.')
const kebab = name => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
const components = {}
const styleKeys=new Map()

function fields(object) {
  if (object && ts.isCallExpression(object) && /^_merge(Models|Defaults)$/.test(object.expression.getText())) {
    const [first, second] = object.arguments
    const result = fields(first)
    if (object.expression.getText() === '_mergeModels') for (const [key, value] of fields(second)) result.set(key, value)
    return result
  }
  const result = new Map()
  for (const member of object?.properties ?? []) {
    if (ts.isPropertyAssignment(member)) result.set(member.name.text, member.initializer)
    else if (ts.isSpreadAssignment(member)) {
      for (const [key, value] of fields(member.expression)) result.set(key, value)
    }
  }
  return result
}
function api(code, name, vue) {
  const file = ts.createSourceFile('component.ts', code, ts.ScriptTarget.Latest, true)
  let options
  const events = new Set()
  const props = {}
  function walk(node) {
    if (ts.isCallExpression(node) && /defineComponent$/.test(node.expression.getText()) &&
      (vue ? ts.isExportAssignment(node.parent) : node.parent.name?.getText() === name)) options = fields(node.arguments[0])
    ts.forEachChild(node, walk)
  }
  walk(file)
  for (const [key, value] of fields(options?.get('props'))) {
    if (key.endsWith('Modifiers')) continue
    const config = fields(value)
    const type = (config.get('type') ?? value).getText()
    props[key] = {
      type: type === 'null' || type.startsWith('{') ? 'unknown' : type,
      required: config.get('required')?.getText() === 'true',
      defaultExpression: config.get('default')?.getText(),
    }
  }
  const emits = options?.get('emits')
  if (emits) {
    for (const key of fields(emits).keys()) events.add(key)
    function strings(node) {
      if (ts.isStringLiteral(node)) events.add(node.text)
      ts.forEachChild(node, strings)
    }
    if (!ts.isObjectLiteralExpression(emits)) strings(emits)
  }
  if (name === 'TraceCollapsible') {
    for (const key of ['open', 'defaultOpen', 'disabled', 'lazyMount', 'unmountOnExit']) props[key] = { type: 'Boolean', required: false }
    events.add('update:open')
  }
  if (vue && code.includes('_useModel(') && ![...events].some(event => event.startsWith('update:'))) {
    throw Error('Missing v-model in ' + name)
  }
  return { props, events: unique(events), models: unique([...events].filter(e => e.startsWith('update:')).map(e => e.slice(7))) }
}

for (const [name, filename] of [...files].sort()) {
  const source = read(filename)
  const vue = filename.endsWith('.vue')
  const { descriptor } = vue ? parse(source, { filename }) : {}
  const script = descriptor?.scriptSetup ? compileScript(descriptor, {
    id: name, fs: { fileExists: existsSync, readFile: read },
  }).content : descriptor?.script?.content ?? source
  const template = descriptor?.template?.content ?? ''
  const slots = vue ? unique([...template.matchAll(/<slot\b([^>]*?)\/?\s*>/g)].map(m => {
    const attr = /(:?)name=["']([^"']+)/.exec(m[1])
    return attr ? (attr[1] ? '{' + attr[2] + '}' : attr[2]) : 'default'
  })) : ['default']
  if (/slots\.default\b/.test(source) && !slots.includes('default')) slots.unshift('default')
  const imports = [...source.replace(/<script[^>]*>/g,'\n').matchAll(/^import\s+(?!type\b)([^'";]+?)\s+from\s+['"]([^'"]+)['"]/gm)]
  const dependencies = []
  const external = []
  const modules = []
  const keys = [kebab(name)]
  if (name.startsWith('Resizable')) keys.push('resizable')
  if (name === 'TraceCollapsibleContent') keys.push('trace-collapsible-content-inner')
  if (vue) {
    keys.push(filename)
    for (const m of template.replaceAll('${dsPrefix}', 'alma').matchAll(/alma-([\w-]+)/g)) keys.push(m[1].split(/__|--/)[0])
    for (const style of descriptor.styles) if (style.src) keys.push(join(dirname(filename), style.src))
  }
  for (const [, spec, path] of imports) {
    if (!path.startsWith('.')) external.push(path)
    else {
      const target = join(dirname(filename), path)
      if (path.endsWith('.vue')) {
        const item = [...files].find(([, file]) => file === target)
        if (item) dependencies.push(item[0])
        else modules.push(target)
      } else {
        modules.push(target)
        for (const symbol of spec.match(/\w+/g) ?? []) if (files.get(symbol) === target + '.ts') dependencies.push(symbol)
      }
    }
  }
  const recipe = compositions[name[0].toLowerCase() + name.slice(1)]
  for (const { component } of recipe?.parts ?? []) {
    const child = component[0].toUpperCase() + component.slice(1)
    if (!files.has(child)) throw Error('Unknown recipe dependency ' + child)
    dependencies.push(child)
  }
  if (name === 'ResizablePanelGroup') dependencies.push('ResizablePanel', 'ResizableHandle')
  if (name === 'Text') {
    for (const token of profile) {
      if (/^--alma-typography-(body|caption|code|display|heading|label|subhead|title)-(sm|md|lg)-/.test(token)) keys.push(token)
    }
  }
  const tokens = unique([...keys.flatMap(key => profile.has(key) ? [key] : [...(usages.get(key) ?? [])]),
    ...(source.replaceAll('${dsPrefix}', 'alma').match(/--alma-[\w-]+/g) ?? []).filter(key => profile.has(key))])
  styleKeys.set(name,keys)
  components[name] = {
    source: filename, ...api(script, name, vue), slots,
    visualAxes: axes[name], visualDefaults: builtins[name],
    dependencies: { components: unique(dependencies), modules: unique(modules), packages: unique(external) },
    tokens, composition: composition[name], example: examples[name],
  }
}
for (const [name, rules] of Object.entries(composition)) {
  const links = [name, rules.parent, ...rules.suggestedChildren ?? [],
    ...(rules.sequence ?? []).flatMap(n => typeof n === 'string' ? [n] : n.repeat), ...(rules.alternatives ?? []).flatMap(n => n.children ?? [])]
  for (const ref of links.filter(Boolean)) if (!components[ref]) throw Error('Unknown component ' + ref)
}
for (const [name, source] of Object.entries(examples)) {
  const { errors } = compileTemplate({ filename: name + '.vue', source, id: name })
  if (errors.length) throw errors[0]
  for (const [, tag] of source.matchAll(/<([A-Z]\w+)/g)) if (!components[tag]) throw Error('Unknown example tag ' + tag)
}
const data = {
  schemaVersion: 1, package: '@alma-tokens/ds-vue', framework: 'vue3', entry: 'src/index.ts',
  tokenProfile: '@alma-tokens/tokens/css/alma.css',
  rules: [
    'Use named imports from the public entry. Internal dependencies are not required children.',
    'Use Vue slots for composition and v-model for paired props and update events.',
    'Use semantic Alma tokens for presentation. Preserve accessible names and keyboard operation.',
    'Props describe compiled Vue runtime types. Resolve unknown types and forwarded attributes in source. Never execute defaultExpression.',
    'Token lists are static references from component and shared styles. Dynamic tokens and inherited styles can add more.',
    'Composition rules are authored recommendations. Omitted rules do not imply arbitrary children.',
  ],
  behavior: await behaviorAdapters(components),
  materialContract, referenceAliases: catalog, components,
}
const output = 'contracts/components.json'
const json = JSON.stringify(data, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (read(output) !== json) throw Error('Stale components.json. Run pnpm components:generate.')
} else {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, json)
}
const recipes=profileRecipes(components,styleKeys,rules)
const recipeFile='contracts/recipes.json'
const serialized=JSON.stringify(recipes)+'\n'
if(process.argv.includes('--check')){
  if(read(recipeFile)!==serialized)throw Error('Stale recipe declarations. Run pnpm components:generate.')
} else writeFileSync(recipeFile,serialized)
console.log(Object.keys(components).length,'components',Object.keys(recipes.components).length,'recipe consumers')
