// What a dev page's signal says as a game loads, moves to another scene, and fails.
import { afterEach, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'

const script = readFileSync(new URL('./scenemanager.loading.js', import.meta.url), 'utf8')
afterEach(() => { vi.unstubAllGlobals(); delete (globalThis as any).__loading })

// The script run as a page runs it, and what the page's window is told.
function opened() {
  const heard: Record<string, (e: any) => void> = {}
  vi.stubGlobal('addEventListener', (type: string, f: (e: any) => void) => { heard[type] = f })
  new Function(script)()
  return { it: (globalThis as any).__loading, heard }
}

test('a game is loading until what it waits on is done and drawn, and again on its next scene', () => {
  const { it } = opened()
  expect(it.state).toBe('loading')
  it.begin('scene main')
  expect([it.state, it.waiting]).toEqual(['loading', 'scene main'])
  it.frame(() => '3 files')
  expect([it.state, it.waiting]).toEqual(['loading', '3 files'])
  for (let i = 0; i < 3; i++) it.frame(() => undefined)
  expect([it.state, it.waiting]).toEqual(['loaded', undefined])
  it.begin('scene next')
  expect(it.state).toBe('loading')
})

test('a game that stops has failed with its error, and one that draws on has not', () => {
  const { it, heard } = opened()
  heard.unhandledrejection({ reason: new Error('no such scene') })
  expect(it.state).toBe('failed')
  expect(it.error).toContain('no such scene')
  it.frame(() => undefined)
  expect(it.state).toBe('loading')
})
