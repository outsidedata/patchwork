// The signal of a game's dev page, `window.__loading`: whether the game is loading, has loaded or has failed, for
// whoever drives the page (`good-webviews`, the profilers) to wait on. Nothing of it is drawn. The bundle writes this
// script first in the <head> of every `dev.html` (`scripts/bundle.ts`), a classic one, so it is there before the
// game's code and hears that code fail.
//
//   state     'loading', 'loaded' or 'failed'
//   waiting   while it is loading, what on, in words
//   error     once it has failed, the error
//
// `load` and `view` (`scenemanager.addon.ts`) tell it a scene has begun to load, `begin(what)`, and that a whole frame
// was drawn, `frame(ask)`, `ask` handing back what the page's plugins still wait on, or undefined. It has loaded after
// three such frames running with nothing waited on: a file lands on one, what it makes starts compiling on the next,
// and that is counted on the one after. It has failed once `fail(e)` is called, or, before the first whole frame, an
// error nothing caught or a script that would not load; a whole frame drawn after that takes it back. No time is read.
(() => {
  const FRAMES = 3
  let on = 'the page\'s code', still = 0, drawn = false, error
  const it = globalThis.__loading = {
    get state() { return error !== undefined ? 'failed' : still < FRAMES ? 'loading' : 'loaded' },
    get waiting() { return it.state === 'loading' ? on : undefined },
    get error() { return error },
    begin(what) { on = what; still = 0 },
    frame(ask) {
      error = undefined
      drawn = true
      if (still === FRAMES) return
      const what = ask()
      on = what ?? 'its first frames'
      still = what === undefined ? still + 1 : 0
    },
    fail(e) { error = String(e?.stack ?? e) },
  }
  addEventListener('error', e => {
    if (drawn) return
    if (e.target?.tagName === 'SCRIPT') it.fail(`${e.target.src} would not load`)
    else if (e.message) it.fail(e.error ?? e.message)
  }, true)
  addEventListener('unhandledrejection', e => { if (!drawn) it.fail(e.reason) })
})()
