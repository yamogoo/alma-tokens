import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cwd = mkdtempSync(join(tmpdir(),'alma-public-'))
const projects = ['generators/colors','generators/foundations','generators/typography','generators/md3',
  'packages/core/tokens','packages/tokens','packages/core/exporters','packages/core/compiler']
for (const path of ['package.json','pnpm-workspace.yaml','pnpm-lock.yaml','scripts','packages/ds-vue/src','generators/types.ts',...projects]) {
  cpSync(path,join(cwd,path),{recursive:true,filter:path=>!/(^|\/)(node_modules|dist|\.turbo|coverage)(\/|$)/.test(path)})
}
// Only external tools use the installed dependencies. Workspace edges point inside this copy.
const names = new Map(projects.map(dir=>[JSON.parse(readFileSync(dir+'/package.json')).name,dir]))
for (const dir of ['.',...projects]) {
  const pkg = JSON.parse(readFileSync(dir+'/package.json'))
  for (const dep of Object.keys({...pkg.dependencies,...pkg.devDependencies})) {
    const source = names.has(dep) ? join(cwd,names.get(dep)) : realpathSync(join(dir,'node_modules',dep))
    const dest = join(cwd,dir,'node_modules',dep)
    mkdirSync(join(dest,'..'),{recursive:true})
    symlinkSync(source,dest,'dir')
    if (!names.has(dep)) {
      const {bin} = JSON.parse(readFileSync(join(source,'package.json')))
      const tools = typeof bin === 'string' ? {[dep.split('/').at(-1)]:bin} : bin
      for (const [name, file] of Object.entries(tools ?? {})) {
        const folder = join(cwd,dir,'node_modules/.bin')
        mkdirSync(folder,{recursive:true})
        symlinkSync(join(source,file),join(folder,name))
      }
    }
  }
}
const run = (command,args) => execFileSync(command,args,{cwd,stdio:'inherit'})
run(process.execPath,['scripts/check-boundaries.mjs'])
for (const task of ['build','typecheck','test']) run('pnpm',['-r','--workspace-concurrency=2','run',task])
run(process.execPath,['scripts/verify-generator-packages.mjs'])
