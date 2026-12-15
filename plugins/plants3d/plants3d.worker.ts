// A worker of plants3d's browser half (`plants3d.plugin.ts`, Workers): it holds the sheet the page last sent and
// grows, draws and lays out each plant the page asks for (`plants3d.laid.ts`, which says what is sent each way).
import { holder, serve, type Answer, type Asked } from './plants3d.laid.ts'

const send = (globalThis as unknown as { postMessage(message: Answer, transfer: Transferable[]): void }).postMessage.bind(globalThis)
const h = holder()

globalThis.addEventListener('message', (e: Event) => serve(h, (e as MessageEvent).data as Asked, send))
