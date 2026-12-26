import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inputIntentBindings } from '../src/inputBindings.ts'
import {profileValue} from '@alma-tokens/tokens/theme'
import { inputAxes } from '@alma-tokens/tokens/recipe-facets'
import * as sass from 'sass'

const postcss = createRequire(import.meta.resolve('vite'))('postcss')
const read = file => readFileSync(file, 'utf8')
const refs = value => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1])
const profile = new Set([...read('../tokens/css/alma.css').matchAll(/(--alma-[\w-]+):/g)].map(m => m[1]))

// Layout keywords, relative layout proportions, zero, full opacity and currentColor
// have no authored scale value. Inspect mixed values and every local alias branch.
function hasLiteral(prop, value) {
  const body = value.replaceAll(/--[\w-]+/g, '')
  if (/(?:#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch|color|cubic-bezier)\(|\b(?:black|white|red|green|blue)\b)/i.test(body)) return true
  if ([...body.matchAll(/(?<![\w.-])(-?(?:\d*\.)?\d+)(?:px|rem|em|ch|ex|pt|ms|s)\b/g)].some(m => Number(m[1]))) return true
  if (/^(opacity|line-height|font-weight|z-index|stroke-width|scale)$|-fontweight$/.test(prop) && Number(value)) return prop !== 'opacity' || Number(value) !== 1
  return prop === 'font-family' && !/var\(|^(inherit|initial|unset)$/.test(value) || prop === 'font-weight' && /^(bold|bolder|lighter)$/.test(value)
}

export function componentStyles() {
  const rows = []
  const rules = []
  const aliases = new Map()
  const compiled = new Set()
  const usages = new Map()
  const runtime = new Set()
  function scan(file, source = read(file)) {
    if (compiled.has(file) && !file.endsWith('.vue')) return
    compiled.add(file)
    // Exclude only the generated declarations of the token profile.
    const css = sass.compileString(source.replace('@use "../../../tokens/scss/runtime/vueProfile";', ''), {
      url: pathToFileURL(file), logger: sass.Logger.silent,
    }).css
    const ast = postcss.parse(css)
    ast.walkRules(rule=>{
      const declarations=rule.nodes.filter(node=>node.type==='decl').map(node=>[node.prop,node.value+(node.important?' !important':'')])
      if(!declarations.length)return
      const context=[]
      for(let node=rule.parent;node?.type==='atrule';node=node.parent)context.unshift([node.name,node.params])
      rules.push({file,selector:rule.selector,declarations,...context.length?{context}:{}})
    })
    ast.walkDecls(({ prop, value, parent }) => {
      const row = { file, selector: parent.selector ?? '', prop, value, refs: refs(value), literal: hasLiteral(prop, value) }
      rows.push(row)
      if (prop.startsWith('--')) {
        if (!aliases.has(prop)) aliases.set(prop, [])
        aliases.get(prop).push(row)
      }
    })
  }
  scan('src/styles/index.scss')
  for (const name of readdirSync('src/components', { recursive: true }).sort()) {
    if (!/\.(vue|ts)$/.test(name) || /\.(stories|test)\.ts$/.test(name)) continue
    const file = join('src/components', name)
    const source = read(file)
    for (const m of source.matchAll(/<style\b([^>]*?)(?:\/>|>([\s\S]*?)<\/style>)/g)) {
      const path = /src=["']([^"']+)/.exec(m[1])?.[1]
      if (path) scan(join(dirname(file), path))
      else if (m[2]?.trim()) scan(file, m[2])
    }
    for (const m of source.matchAll(/import\s+['"]([^'"]+\.scss)['"]/g)) scan(join(dirname(file), m[1]))
    const script = source.split('<style')[0].replaceAll('${dsPrefix}', 'alma')
    // Beam derives its border name from the public intent list.
    const intents = script.match(/const beamIntents = \[([^\]]+)\]/)
    if (intents) {
      const refs = [...intents[1].matchAll(/'([a-zA-Z]+)'/g)].map(m =>
        '--alma-color-surface-' + m[1].toLowerCase() + '-solid-high-default-border')
      if (!refs.length || refs.some(token => !profile.has(token))) throw Error('Incomplete Beam intent palette')
      aliases.set('--alma-beam-color', [{ refs, literal: false }])
    }
    for (const m of script.matchAll(/--[\w-]+/g)) runtime.add(m[0])
  }
  // The provider installs only the active intent subset in the current scope.
  for(const ref of new Set(Object.values(inputIntentBindings('accent','outline')).flatMap(refs))){
    const bindings=['light','dark'].map(mode=>{
      const value=profileValue(ref,mode,'default')
      if(!value || !refs(value).every(token=>profile.has(token)))throw Error('Missing profile dependency '+ref)
      const relative=/^oklch\(from var\(--alma-color-role-[\w-]+\) l c h \/ var\(--alma-opacity-surface-outline-[\w-]+\)\)$/.test(value)
      return {refs:refs(value),literal:!relative&&hasLiteral(ref,value)}
    })
    aliases.set(ref,bindings)
  }
  // Trace the dynamic Input attributes through their actual Vue profile links.
  for (const treatment of inputAxes.treatment) {
    for (const [name, expression] of Object.entries(inputIntentBindings('accent', treatment))) {
      const references = refs(expression)
      if (!references.some(ref => profile.has(ref)||aliases.has(ref))) throw Error('Missing Input channel ' + expression)
      if (!aliases.has(name)) aliases.set(name, [])
      aliases.get(name).push({ refs: references, literal: hasLiteral(name, expression) })
    }
  }
  const gaps = []
  const stats = { properties: 0, aliases: 0, structural: 0 }
  for (const row of rows) {
    const tokens = new Set()
    const seen = new Set()
    let invalid = row.literal
    const queue = [...row.refs]
    while (queue.length) {
      const ref = queue.pop()
      if (seen.has(ref)) continue
      seen.add(ref)
      if (profile.has(ref)) tokens.add(ref)
      else if (aliases.has(ref)) {
        for (const rule of aliases.get(ref)) {
          invalid ||= rule.literal
          queue.push(...rule.refs)
        }
      } else if (!runtime.has(ref) && row.refs.includes(ref) && !row.value.includes(ref + ',') && ref !== '--height') invalid = true
    }
    if (invalid) gaps.push(row)
    if (tokens.size) {
      stats[row.prop.startsWith('--') ? 'aliases' : 'properties']++
      const keys = [row.file, ...row.selector.matchAll(/\.alma-([\w-]+)/g)].map(key => typeof key === 'string' ? key : key[1].split(/__|--/)[0])
      for (const key of keys) {
        if (!usages.has(key)) usages.set(key, new Set())
        for (const token of tokens) usages.get(key).add(token)
      }
    } else if (!invalid) stats.structural++
  }
  return { stats, gaps, usages, profile, rules }
}
