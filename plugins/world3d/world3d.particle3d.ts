// world3d's mod for particle3d (`addons/scenemanager`'s mods). world3d's bake writes a place's effects file with its
// `spawns` beside particle3d's `effects`, and world3d gives particle3d that file (`world3d.scene.json`'s `parts`);
// `world.particle3d.mods.keys: ['world3d']` has particle3d leave `spawns` to world3d, which reads it.
export const keys = (): string[] => ['spawns']
