import * as THREE from './vendor/three.module.min.js';

const tau = Math.PI*2;
const facets = 16;
const step = tau/facets;
// The shoulders of the three tiers are cut into the same piece of glass.
const profile = [
  [.182,0], [.182,.81], [.25,1.04], [.37,1.31], [.46,1.40],
  [.56,1.37], [.76,1.21], [1.00,1.02], [1.20,.81], [1.29,.74],
  [1.35,1.065], [1.44,1.12], [1.55,1.08], [1.75,.92], [1.96,.74],
  [2.15,.595], [2.25,.51], [2.31,.73], [2.40,.78], [2.51,.71],
  [2.72,.51], [2.93,.33], [3.13,.19], [3.32,.078], [3.43,0],
];
const rims = [4,11,18];
// Keep the seven rows of attachment points distributed over the three shoulders.
const hangingHeights = [.60,.97,1.54,1.89,2.42,2.65,2.92];

function makeRing(y,radius) {
  const twist = .13+(y/3.43)**1.26*1.85;
  return Array.from({length:facets},(_,i) => {
    const angle = twist+i*step;
    const cut = (i%2 ? .82 : 1)*(1+.045*Math.cos(i*2.35));
    return new THREE.Vector3(Math.sin(angle)*radius*cut,y,Math.cos(angle)*radius*cut);
  });
}

function surfaceRadius(rings,y,angle) {
  const ray = new THREE.Vector3(Math.sin(angle),0,Math.cos(angle));
  const row = profile.findIndex(([height]) => height >= y);
  const fraction = (y-profile[row-1][0])/(profile[row][0]-profile[row-1][0]);
  const ring = rings[row].map((point,i) => rings[row-1][i].clone().lerp(point,fraction));
  for (const [i,a] of ring.entries()) {
    const b = ring[(i+1)%facets];
    const ao = ray.x*a.z-ray.z*a.x;
    const bo = ray.x*b.z-ray.z*b.x;
    if (ao*bo > 0) continue;
    const intersection = a.clone().lerp(b,ao/(ao-bo));
    const radius = intersection.dot(ray);
    if (radius > 0) return radius;
  }
  return 0;
}

export function makeGlassTree(anchors,treetop) {
  const canopy = new THREE.Group();
  const quartz = new THREE.MeshPhysicalMaterial({
    vertexColors:true, transparent:true, opacity:.72, depthWrite:false, side:THREE.DoubleSide,
    roughness:.11, transmission:.71, thickness:.29, ior:1.49,
    attenuationColor:0x68c4bd, attenuationDistance:.88,
    clearcoat:1, clearcoatRoughness:.065, envMapIntensity:1.72,
  });
  const jade = new THREE.Color(0x408c80), sky = new THREE.Color(0xb2f9ee);
  const tint = new THREE.Color();
  const rings = profile.map(([y,radius]) => makeRing(y,radius));
  for (let side=0;side<facets;side++) {
    const left = rings.map(ring => ring[side]);
    const right = rings.map(ring => ring[(side+1)%facets]);
    const origin = left[11].clone().lerp(right[11],.5);
    const vertices = [], colors = [];
    for (let row=0;row<profile.length-1;row++) {
      const a = left[row], b = right[row], c = left[row+1], d = right[row+1];
      for (const [point,ringIndex] of [[a,row],[b,row],[c,row+1],[b,row],[d,row+1],[c,row+1]]) {
        vertices.push(point.x-origin.x,point.y-origin.y,point.z-origin.z);
        tint.copy(jade).lerp(sky,.26+.60*point.y/3.43+(side%2)*.09);
        if (rims.includes(ringIndex)) tint.lerp(sky,.18);
        colors.push(tint.r,tint.g,tint.b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const face = new THREE.Mesh(geometry,quartz);
    face.position.copy(origin);
    face.userData.glassCut = {
      left:left.map(point => point.clone().sub(origin).toArray()),
      right:right.map(point => point.clone().sub(origin).toArray()),
      rims,
      ridge:side%2 === 0,
    };
    canopy.add(face);
  }

  const star = treetop.clone();
  star.visible = true;
  star.material = new THREE.MeshPhysicalMaterial({
    color:0xe4fff7, transparent:true, opacity:.87, roughness:.12, transmission:.67,
    thickness:.14, ior:1.51, clearcoat:1, envMapIntensity:1.75,
  });
  star.position.y -= .045;
  star.userData.glassStar = true;
  canopy.add(star);

  const points = anchors.map(({tier,angle}) => {
    const y = hangingHeights[tier]+.038*Math.sin(angle*3+tier);
    const radius = surfaceRadius(rings,y,angle)+.032;
    return new THREE.Vector3(radius*Math.sin(angle),y,radius*Math.cos(angle));
  });
  return {canopy,points};
}
