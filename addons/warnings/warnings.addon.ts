// The page's one stack of warnings: what a plugin or an addon found wrong and left undone, so an agent reads every one
// of them off the window at runtime, `window.__warnings`, with no need to read the code that raised it.
//
// A warning is `{ from, what, fix, at? }`: who raised it (a plugin or an addon), what is wrong, what fixes it, and
// where (a scene, a place, a file). `warn` pushes it onto `globalThis.__warnings`, made on the first warning, and
// writes it once to the console. The same warning (`from`, `what` and `at` alike) is pushed once per process, so a
// warning raised every frame is one entry. `warnings()` hands the stack back, oldest first.
//
// It is an addon because it runs wherever the truth or the page runs, and its stack is that process's: in a tab
// (`index.html`, `dev.html`, every bake's page, all on a loopback) the truth's warnings and the page's are on one
// window; a truth on node (`<game>.server.ts`) writes into the server's stack and console.
//
// Nothing reads the stack to decide anything, and a warning stops nothing. What is wrong is never swapped for
// something else so the program can run: the code that warns leaves that one thing undone.
export type Warning = { from: string; what: string; fix: string; at?: string }

const KEY = '__warnings'

export function warnings(): Warning[] {
  const g = globalThis as unknown as Record<string, Warning[] | undefined>
  return (g[KEY] ??= [])
}

export function warn(w: Warning): void {
  const stack = warnings()
  if (stack.some(o => o.from === w.from && o.what === w.what && o.at === w.at)) return
  stack.push({ ...w })
  console.warn(`${w.from}${w.at ? ` (${w.at})` : ''}: ${w.what}. Fix: ${w.fix}`)
}
