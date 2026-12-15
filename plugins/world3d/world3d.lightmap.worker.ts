// A worker of world3d's browser half (`world3d.lightmap.ts`, `unpacker`): it unpacks a light-map file the bake
// compressed with zstd (`world3d.lightbake.ts`) off the page's thread. Asked `{ id, bytes }`, it answers
// `{ id, bytes }` unpacked, or `{ id, error }`, the bytes handed over each way.
import { decompress } from 'fzstd'

const send = (globalThis as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage.bind(globalThis)

globalThis.addEventListener('message', (e: Event) => {
  const { id, bytes } = (e as MessageEvent).data as { id: number; bytes: ArrayBuffer }
  try {
    const got = decompress(new Uint8Array(bytes))
    const out = got.byteOffset === 0 && got.byteLength === got.buffer.byteLength ? got : got.slice()
    send({ id, bytes: out.buffer }, [out.buffer])
  } catch (error) {
    send({ id, error: String((error as Error)?.message ?? error) }, [])
  }
})
