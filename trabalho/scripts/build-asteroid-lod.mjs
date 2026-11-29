// Gera um nível de detalhe mantendo posições, UVs, materiais e imagens originais.
// Executar: node trabalho/scripts/build-asteroid-lod.mjs
import fs from 'node:fs';
import { MeshoptSimplifier } from '../libs/three/addons/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;
const source = fs.readFileSync(new URL('../itens/asteroid.glb', import.meta.url));
const jsonLength = source.readUInt32LE(12);
const gltf = JSON.parse(source.subarray(20, 20 + jsonLength));
const binStart = 28 + jsonLength;
const binary = source.subarray(binStart, binStart + gltf.buffers[0].byteLength);
const primitive = gltf.meshes[0].primitives[0];
function readAccessor(index) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const components = {SCALAR: 1, VEC2: 2, VEC3: 3}[accessor.type];
  const sizes = {5123: 2, 5125: 4, 5126: 4};
  const readers = {5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE'};
  const result = accessor.componentType === 5126
    ? new Float32Array(accessor.count * components)
    : new Uint32Array(accessor.count * components);
  for (let v = 0; v < accessor.count; v++) {
    for (let c = 0; c < components; c++) {
      const offset = (view.byteOffset || 0) + (accessor.byteOffset || 0) +
        v * (view.byteStride || components * sizes[accessor.componentType]) + c * sizes[accessor.componentType];
      result[v * components + c] = binary[readers[accessor.componentType]](offset);
    }
  }
  return result;
}
const positions = readAccessor(primitive.attributes.POSITION);
const indices = readAccessor(primitive.indices);
const uv = readAccessor(primitive.attributes.TEXCOORD_0);
const [reduced, error] = MeshoptSimplifier.simplifyWithAttributes(
  indices, positions, 3, uv, 2, [0.05, 0.05], null, 1800, 0.03
);
const offset = Math.ceil(binary.length / 4) * 4;
const newBinary = Buffer.alloc(offset + reduced.byteLength);
binary.copy(newBinary);
Buffer.from(reduced.buffer, reduced.byteOffset, reduced.byteLength).copy(newBinary, offset);
const bufferView = gltf.bufferViews.length;
gltf.bufferViews.push({buffer: 0, byteOffset: offset, byteLength: reduced.byteLength, target: 34963});
primitive.indices = gltf.accessors.length;
gltf.accessors.push({bufferView, componentType: 5125, count: reduced.length, type: 'SCALAR'});
gltf.buffers[0].byteLength = newBinary.length;
gltf.asset.extras = {...gltf.asset.extras, lodSource: 'asteroid.glb', simplificationError: error};
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const output = Buffer.alloc(28 + json.length + newBinary.length);
output.writeUInt32LE(0x46546c67, 0);
output.writeUInt32LE(2, 4);
output.writeUInt32LE(output.length, 8);
output.writeUInt32LE(json.length, 12);
output.writeUInt32LE(0x4e4f534a, 16);
json.copy(output, 20);
output.writeUInt32LE(newBinary.length, 20 + json.length);
output.writeUInt32LE(0x004e4942, 24 + json.length);
newBinary.copy(output, 28 + json.length);
fs.writeFileSync(new URL('../itens/asteroid-lod.glb', import.meta.url), output);
console.log(JSON.stringify({originalTriangles: indices.length / 3, lodTriangles: reduced.length / 3, error}));
