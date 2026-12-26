import assert from 'node:assert/strict'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { themeProfile } from '../scripts/themeProfile.mjs'
import { publicCssName } from '@alma-tokens/core-tokens/public-naming'
import { readProfile } from '../scripts/runtimeProfile.mjs'
import { tokenValue } from '../theme.ts'
import { dsPrefix } from '../prefix.ts'
import { paths } from '../themeProfile.ts'

test('theme paths match the current profile, including opaque segments and every Surface leaf', async () => {
  const source = await readFile(new URL('../css/alma.css', import.meta.url), 'utf8')
  assert.equal(themeProfile(source), await readFile(new URL('../themeProfile.ts', import.meta.url), 'utf8'))
  const surfaces=paths.filter(path=>path.startsWith('color.surface.'))
  assert.equal(surfaces.filter(path=>!path.includes('.outline.')).length,1296)
  assert.equal(surfaces.filter(path=>path.includes('.outline.')).length,8*2*6*3)
  assert.equal(paths.filter(path => path.startsWith('sizing.archetype.control.')).length, 22)
  const blocks = readProfile(source)
  for (const mode of ['light', 'dark']) {
    for (const density of ['default', 'compact', 'comfortable']) {
      const expected = new Map()
      for (const [selector, declarations] of blocks) {
        if (selector.startsWith('@media')) continue
        if (selector.startsWith('[') && !selector.includes(`"${mode}"`) && !selector.includes(`"${density}"`)) continue
        for (const [name, value] of declarations) expected.set(name, value)
      }
      for (const path of paths) {
        const name = publicCssName(dsPrefix + '.' + path)
        assert.equal(tokenValue({}, path, mode, density), expected.get(name), name)
      }
    }
  }
  const custom = source.replaceAll('-palette-blue-', '-palette-blue-sky-')
  assert.match(themeProfile(custom), /'color\.palette\.blue-sky\.500'/)
})

test('isolated fixture rebases the complete palette → role → surface chain', async t => {
  const dir = await mkdtemp(new URL('../.theme-fixture-', import.meta.url))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = pathToFileURL(dir + '/')
  for (const file of ['theme.ts', 'themeProfile.ts', 'recipeTokenKinds.ts']) {
    await copyFile(new URL('../' + file, import.meta.url), new URL(file, root))
  }
  await writeFile(new URL('prefix.ts', root), 'export const dsPrefix = "custom-ds"')
  const { resolveScope } = await import(new URL('theme.ts', root))
  const scope = resolveScope({ 'color.palette.deepblue.650': '#123456' }, 'light', 'fixture')
  assert.equal(scope['--custom-ds-color-role-accent-650'], 'var(--custom-ds-color-palette-deepblue-650)')
  assert.match(scope['--custom-ds-color-surface-accent-solid-high-default-bg'], /var\(--custom-ds-color-role-accent-650\)/)
  assert.doesNotMatch(JSON.stringify(scope), /--alma-/)
})
