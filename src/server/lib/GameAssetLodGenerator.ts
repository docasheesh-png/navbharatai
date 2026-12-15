/** Bounded optional static LOD generation using the installed Three.js modifier; never simplify rigs. */
export function gameAssetLodSource(): string {
  return `function simplifySync(geometry: THREE.BufferGeometry, removeCount: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const indexAttr = geometry.getIndex();
  const n = position.count;
  const tris: number[][] = [];
  if (indexAttr) { for (let i = 0; i < indexAttr.count; i += 3) tris.push([indexAttr.getX(i), indexAttr.getX(i + 1), indexAttr.getX(i + 2)]); }
  else { for (let i = 0; i < n; i += 3) tris.push([i, i + 1, i + 2]); }
  const alive = new Uint8Array(n); alive.fill(1);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const link = (a: number, b: number) => { if (adj[a].indexOf(b) < 0) adj[a].push(b); };
  for (const [a, b, c] of tris) { link(a, b); link(a, c); link(b, a); link(b, c); link(c, a); link(c, b); }
  let left = n;
  const target = Math.max(8, n - removeCount);
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += position.getX(i); cy += position.getY(i); cz += position.getZ(i); }
  cx /= n; cy /= n; cz /= n;
  const fromCentre = (i: number) => { const x = position.getX(i) - cx, y = position.getY(i) - cy, z = position.getZ(i) - cz; return x * x + y * y + z * z; };
  const dist2 = (i: number, j: number) => { const x = position.getX(i) - position.getX(j), y = position.getY(i) - position.getY(j), z = position.getZ(i) - position.getZ(j); return x * x + y * y + z * z; };
  while (left > target) {
    let bestD = Infinity, u = -1, v = -1;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      for (const j of adj[i]) {
        if (!alive[j] || j < i) continue;
        const d = dist2(i, j);
        if (d < bestD) { bestD = d; u = i; v = j; }
      }
    }
    if (u < 0) break;
    const drop = fromCentre(u) > fromCentre(v) ? v : u;
    const keep = drop === u ? v : u;
    alive[drop] = 0;
    for (const j of adj[drop]) {
      const at = adj[j].indexOf(drop);
      if (at >= 0) adj[j].splice(at, 1);
      if (j !== keep && alive[j] && adj[keep].indexOf(j) < 0) { adj[keep].push(j); adj[j].push(keep); }
    }
    adj[drop].length = 0;
    left--;
  }
  const map = new Int32Array(n); map.fill(-1);
  const kept: number[] = [];
  for (let i = 0; i < n; i++) if (alive[i]) { map[i] = kept.length; kept.push(i); }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) {
    const attr = geometry.getAttribute(name);
    const item = attr.itemSize;
    const arr = new Float32Array(kept.length * item);
    for (let i = 0; i < kept.length; i++) for (let k = 0; k < item; k++) arr[i * item + k] = attr.getComponent(kept[i], k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, item));
  }
  const ix: number[] = [];
  for (const [a, b, c] of tris) {
    const A = map[a], B = map[b], C = map[c];
    if (A < 0 || B < 0 || C < 0 || A === B || B === C || A === C) continue;
    ix.push(A, B, C);
  }
  out.setIndex(ix);
  return out;
}
function addStaticGameAssetLods(root: THREE.Object3D, height: number, animated: boolean): number {
  if (animated) return 0;
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
  let vertices = 0, levels = 0;
  const started = performance.now();
  const modifier = new SimplifyModifier();
  for (const mesh of meshes) {
    if (levels >= 8 || performance.now() - started > 80) break;
    const g = mesh.geometry, p = g.getAttribute('position');
    if (!p || p.count < 200 || p.count > 2000 || vertices + p.count > 6000 || !mesh.parent || mesh.children.length
      || mesh instanceof THREE.SkinnedMesh || mesh instanceof THREE.InstancedMesh || !mesh.visible || Array.isArray(mesh.material) || g.groups.length > 1
      || Object.values(g.morphAttributes).some(v => Array.isArray(v) && v.length > 0) || (g.index?.count ?? p.count) > 12000
      || Object.keys(g.attributes).some(n => !['position','normal','uv','tangent','color'].includes(n))) continue;
    vertices += p.count;
    let reduced: THREE.BufferGeometry | undefined;
    try {
      const requested = Math.floor(p.count * 0.4);
      const produced = modifier.modify(g, requested);
      // r186: SimplifyModifier.modify is async (meshoptimizer). This pass is synchronous and
      // budgeted at 80ms, so a promise is dropped and the same vertex count is removed here.
      if (produced && typeof (produced as { then?: unknown }).then === 'function') {
        (produced as Promise<unknown>).catch(() => undefined);
        reduced = simplifySync(g, requested);
      } else reduced = produced as THREE.BufferGeometry;
      const q = reduced.getAttribute('position');
      const before = (g.index?.count ?? p.count) / 3, after = (reduced.index?.count ?? q?.count ?? 0) / 3;
      if (!q || after < 4 || after > before * 0.8) throw Error('No useful LOD saving');
      for (let i=0;i<q.count;i++) if (![q.getX(i),q.getY(i),q.getZ(i)].every(Number.isFinite)) throw Error('Invalid LOD position');
      g.computeBoundingBox(); reduced.computeBoundingBox();
      const a = g.boundingBox!, b = reduced.boundingBox!, extent = a.getSize(new THREE.Vector3());
      for (const axis of ['x','y','z'] as const) if (Math.abs(a.min[axis]-b.min[axis]) > Math.max(extent[axis]*0.1,1e-5)
        || Math.abs(a.max[axis]-b.max[axis]) > Math.max(extent[axis]*0.1,1e-5)) throw Error('LOD silhouette bounds changed');
      const far = new THREE.Mesh(reduced, mesh.material); far.castShadow = mesh.castShadow; far.receiveShadow = mesh.receiveShadow;
      const lod = new THREE.LOD(); lod.position.copy(mesh.position); lod.quaternion.copy(mesh.quaternion); lod.scale.copy(mesh.scale);
      const parent = mesh.parent; parent.add(lod);
      mesh.position.set(0,0,0); mesh.quaternion.identity(); mesh.scale.set(1,1,1);
      lod.addLevel(mesh,0); lod.addLevel(far,Math.max(8,height*12),0.2);
      levels++; reduced = undefined;
    } catch { if (typeof reduced?.dispose === 'function') reduced.dispose(); } // Original mesh is untouched if generation is unsuitable.
  }
  return levels;
}
`;
}
