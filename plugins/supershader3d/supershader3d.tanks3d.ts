// supershader3d's mod for tanks3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.tanks3d.mods: { models: 'supershader3d' }` has tanks3d draw every piece of a tracked vehicle, each a pro-ng
// glb with its own looks file, in the scene's one shader: the same `models(plugins)` as box3dvehicle's
// (`supershader3d.box3dvehicle.ts` says what it hands back). supershader3d is listed before tanks3d.
export { models } from './supershader3d.box3dvehicle.ts'
