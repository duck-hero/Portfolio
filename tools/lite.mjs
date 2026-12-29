// Makes public/models/duck-lite.glb, the phone version, from duck.glb: a quarter of the triangles, same shape.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer && node tools/lite.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const [, , from = 'public/models/duck.glb', to = 'public/models/duck-lite.glb'] = process.argv
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const duck = await io.read(from)
await duck.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.004 }), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(to, duck)
