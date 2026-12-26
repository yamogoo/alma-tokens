import { ALMA_FOUNDATION_PROFILES, getAlmaFoundationProfile, type AlmaFoundationProfileDefinition } from '@alma-tokens/foundations'
import { initialRuntimeState, type AlmaPlatform, type AlmaRuntimeProfile, type AlmaRuntimeState, type RuntimeCleanup, type RuntimeOptions, type RuntimeSource } from './types'

const defaultProfiles: Partial<Record<AlmaPlatform, AlmaRuntimeProfile>> = {
  macos: 'desktop', windows: 'desktop', linux: 'desktop', ios: 'mobile', android: 'mobile',
}

export function normalizePlatform(value: unknown): AlmaPlatform {
  switch (value) {
    case 'macos': case 'windows': case 'linux': case 'ios': case 'android': return value
    default: return 'unknown'
  }
}

export function resolveRuntimeProfile(state: Pick<AlmaRuntimeState, 'runtime' | 'platform'>, options: RuntimeOptions = {}): Readonly<AlmaFoundationProfileDefinition> | undefined {
  if (options.syncProfile === false) return undefined
  const explicitPlatform = options.platform && options.platform !== 'auto'
  const platform = explicitPlatform ? normalizePlatform(options.platform) : state.platform
  const automatic = state.runtime === 'tauri' || explicitPlatform ? defaultProfiles[platform] : undefined
  const id = options.profile ?? options.profiles?.[platform] ?? automatic
  return id && Object.hasOwn(ALMA_FOUNDATION_PROFILES, id) ? getAlmaFoundationProfile(id) : undefined
}

function clean(cleanup: RuntimeCleanup) {
  void Promise.resolve().then(cleanup).catch(() => {})
}

export function createRuntimeAdapter(options: RuntimeOptions = {}, source?: RuntimeSource) {
  let root: HTMLElement | null = null
  let state: Readonly<AlmaRuntimeState> = Object.freeze(initialRuntimeState())
  let nativeTheme: AlmaRuntimeState['systemTheme'] = null
  let browserTheme: AlmaRuntimeState['systemTheme'] = null
  let ready = false
  let disposed = false
  let startup: Promise<void> | undefined
  const listeners = new Set<(state: Readonly<AlmaRuntimeState>, ready: boolean) => void>()
  const cleanups: RuntimeCleanup[] = []
  const attributes = new Map<string, { previous: string | null; written: string | null }>()

  function attribute(name: string, value: string | null) {
    if (!root) return
    if (!attributes.has(name)) attributes.set(name, { previous: root.getAttribute(name), written: value })
    const entry = attributes.get(name)!
    entry.written = value
    if (root.getAttribute(name) === value) return
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }

  function releaseAttribute(name: string) {
    const entry = attributes.get(name)
    if (!entry || !root) return
    if (root.getAttribute(name) === entry.written) {
      if (entry.previous === null) root.removeAttribute(name)
      else root.setAttribute(name, entry.previous)
    }
    attributes.delete(name)
  }

  function render() {
    attribute('data-alma-runtime', state.runtime)
    attribute('data-alma-platform', state.platform)
    attribute('data-alma-system-theme', state.systemTheme)
    attribute('data-alma-window-focused', state.focused?.toString() ?? null)
    attribute('data-alma-window-maximized', state.maximized?.toString() ?? null)
    attribute('data-alma-window-fullscreen', state.fullscreen?.toString() ?? null)
    attribute('data-alma-window-scale-factor', state.scaleFactor?.toString() ?? null)
    if(root?.hasAttribute('data-alma-built-platform'))return
    const profile = resolveRuntimeProfile(state, options)
    if (profile) {
      attribute('data-alma-foundation-profile', profile.id)
      // The existing export's platform axis is a carrier, independent of the selected profile.
      attribute('data-platform', profile.target === 'android' ? 'mobile' : profile.target)
    } else {
      releaseAttribute('data-alma-foundation-profile')
      releaseAttribute('data-platform')
    }
  }

  function publish(patch: Partial<AlmaRuntimeState> = {}, force = false) {
    if (disposed) return
    const next = { ...state, ...patch, systemTheme: nativeTheme ?? browserTheme }
    if (options.platform && options.platform !== 'auto') next.platform = normalizePlatform(options.platform)
    if (!force && (Object.keys(next) as Array<keyof AlmaRuntimeState>).every(key => next[key] === state[key])) return
    state = Object.freeze(next)
    render()
    for (const listener of listeners) listener(state, ready)
  }

  function addCleanup(cleanup: RuntimeCleanup) {
    if (disposed) clean(cleanup)
    else cleanups.push(cleanup)
  }

  async function initialize() {
    if (disposed || typeof document === 'undefined') return
    root = typeof options.root === 'function' ? options.root() : options.root ?? document.documentElement
    const media = root?.ownerDocument.defaultView?.matchMedia?.('(prefers-color-scheme: dark)')
    if (media) {
      browserTheme = media.matches ? 'dark' : 'light'
      const change = (event: MediaQueryListEvent) => {
        browserTheme = event.matches ? 'dark' : 'light'
        publish()
      }
      media.addEventListener('change', change)
      addCleanup(() => media.removeEventListener('change', change))
    }
    publish({}, true)
    try {
      await source?.({
        get active() { return !disposed },
        syncWindowState: options.syncWindowState !== false,
        addCleanup,
        update(patch) {
          if ('systemTheme' in patch) nativeTheme = patch.systemTheme === 'light' || patch.systemTheme === 'dark' ? patch.systemTheme : null
          publish(patch)
        },
      })
    } finally {
      if (!disposed) {
        ready = true
        publish({}, true)
      }
    }
  }

  function start() {
    if (startup) return startup
    let resolve!: () => void
    let reject!: (reason: unknown) => void
    startup = new Promise<void>((done, fail) => { resolve = done; reject = fail })
    void initialize().then(resolve, error => { dispose(); reject(error) })
    return startup
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const cleanup of cleanups) clean(cleanup)
    cleanups.length = 0
    listeners.clear()
    for (const name of attributes.keys()) releaseAttribute(name)
  }

  return {
    get state() { return state },
    get isReady() { return ready },
    get profile() { return resolveRuntimeProfile(state, options)?.id ?? null },
    start,
    subscribe(listener: (state: Readonly<AlmaRuntimeState>, ready: boolean) => void) {
      if (disposed) return () => {}
      listeners.add(listener)
      listener(state, ready)
      return () => { listeners.delete(listener) }
    },
    dispose,
  }
}

export type AlmaRuntimeAdapter = ReturnType<typeof createRuntimeAdapter>
