// A section of a bake: `section(name, work)` prints `Baking <name>...`, runs `work`, and prints
// `...done baking <name> in: <s>s`, or, when `work` throws, `...failed baking <name> after: <s>s` and throws it on.
// Everything printed while `work` runs lands between the two lines; a section inside another is indented two spaces
// more. The depth is carried by the async call (`AsyncLocalStorage`), so sections run at once (`Promise.all`) each
// stand at the depth they were started at. Core's bake (`bake.ts`) gives its stages and every tool one, a plugin's
// bake its places and steps, and a bake file has it as the `section` tool.
import { AsyncLocalStorage } from 'node:async_hooks'
import { performance } from 'node:perf_hooks'

const depth = new AsyncLocalStorage<number>()

export async function section<T>(name: string, work: () => T | Promise<T>): Promise<T> {
  const at = depth.getStore() ?? 0
  const indent = '  '.repeat(at)
  const started = performance.now()
  const seconds = () => ((performance.now() - started) / 1000).toFixed(1)
  console.log(`${indent}Baking ${name}...`)
  try {
    const out = await depth.run(at + 1, work)
    console.log(`${indent}...done baking ${name} in: ${seconds()}s`)
    return out
  } catch (e) {
    console.log(`${indent}...failed baking ${name} after: ${seconds()}s`)
    throw e
  }
}
