import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, normalize, relative } from 'node:path'
import ts from 'typescript'

const packages = new Map()
for (const parent of ['generators','packages','packages/core','apps']) {
  if (!existsSync(parent)) continue
  for (const child of readdirSync(parent)) {
    const dir = join(parent, child)
    if (child.startsWith('.') || !existsSync(join(dir,'package.json'))) continue
    const pkg = JSON.parse(readFileSync(join(dir,'package.json')))
    packages.set(pkg.name,{dir,pkg})
  }
}
const done = new Set()
function check(name, chain = []) {
  if (chain.includes(name)) throw Error('Package cycle ' + [...chain,name].join(' → '))
  if (done.has(name)) return
  const {dir,pkg} = packages.get(name)
  const dependencies = {...pkg.dependencies,...pkg.peerDependencies,...pkg.optionalDependencies}
  for (const target of Object.keys(dependencies)) {
    if (!packages.has(target)) continue
    if (!dir.startsWith('apps/') && packages.get(target).dir.startsWith('apps/')) throw Error(name+' imports '+target)
    check(target,[...chain,name])
  }
  done.add(name)
  if (!/^(generators\/|packages\/core\/|packages\/tokens$)/.test(dir)) return
  const root = existsSync(join(dir,'src')) ? join(dir,'src') : dir
  for (const file of readdirSync(root,{recursive:true})) {
    if (!/\.[jt]s$/.test(file) || /^(node_modules|tests|dist|scripts)\//.test(file)) continue
    const filename = join(root,file)
    const source = readFileSync(filename,'utf8')
    for (const {fileName: id} of ts.preProcessFile(source,true,true).importedFiles) {
      const fail = reason => {throw Error(filename+' → '+id+' · '+reason)}
      if (id.startsWith('.')) {
        const path = normalize(join(filename,'..',id))
        if (relative(dir,path).startsWith('..') && !/^generators\/types\.[jt]s$/.test(path)) fail('private import')
        continue
      }
      const target = id.split('/').slice(0,id.startsWith('@')?2:1).join('/')
      if (/^(vue|pinia|@vue\/|@tauri-apps\/|@alma-tokens\/ds-vue|node:)/.test(target)) fail('host dependency')
      if (!Object.hasOwn(dependencies,target)) fail('undeclared dependency')
      const spec = packages.get(target)?.pkg.exports
      if (spec && id!==target && !Object.hasOwn(spec,'.'+id.slice(target.length))) fail('private subpath')
    }
  }
}
for (const name of packages.keys()) check(name)
console.log('Checked dependency boundaries for',done.size,'packages')
