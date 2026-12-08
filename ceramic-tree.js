import * as THREE from './vendor/three.module.min.js';

const tau = 2*Math.PI;
const segments = 72;
const profile = [
  [.182,.01], [.182,.43], [.211,.47], [.26,.47], [.37,.44], [.43,.66],
  [.49,1.13], [.56,1.34], [.65,1.38], [.73,1.35], [.84,1.27], [.98,1.11], [1.10,.96], [1.16,.91],
  [1.21,1.06], [1.28,1.16], [1.37,1.16], [1.48,1.10], [1.60,.97], [1.73,.81], [1.78,.78],
  [1.83,.90], [1.90,.94], [1.99,.89], [2.09,.82], [2.21,.67], [2.28,.58],
  [2.33,.68], [2.39,.71], [2.49,.65], [2.60,.55], [2.72,.43], [2.79,.37],
  [2.84,.46], [2.92,.46], [3.02,.38], [3.14,.27], [3.27,.15], [3.39,.063], [3.445,.012],
];
const foot = profile[0][0], tip = profile.at(-1)[0];
const bands = [.63,1.29,1.89,2.38,2.88];
const hangingHeights = [.66,.97,1.36,1.94,2.42,2.64,2.98];

function ceramicRadius(y,radius,angle) {
  const fluting = .037*Math.cos(7*angle+y*1.40)+.017*Math.cos(3*angle-y*.7);
  return radius*(1+fluting);
}

function glazeTexture() {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1024;
  const height = canvas.height = 576;
  const ctx = canvas.getContext('2d');
  const yAt = value => (tip-value)*height/(tip-foot);
  const clay = ctx.createLinearGradient(0,0,0,height);
  clay.addColorStop(0,'#fff8e8');
  clay.addColorStop(.62,'#f3e5cd');
  clay.addColorStop(.93,'#f5e5cc');
  clay.addColorStop(.97,'#c79b76');
  clay.addColorStop(1,'#ac7f5c');
  ctx.fillStyle = clay;
  ctx.fillRect(0,0,width,height);

  let seed = 114219;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  ctx.fillStyle = '#74543b45';
  ctx.beginPath();
  for (let i=0;i<1800;i++) {
    const x = random()*width, y = random()*height, r = .28+.78*random()**2;
    ctx.moveTo(x+r,y);
    ctx.arc(x,y,r,0,tau);
  }
  ctx.fill();

  for (const [index,level] of bands.entries()) {
    const glaze = ctx.createLinearGradient(0,yAt(level+.16),0,yAt(level-.185));
    glaze.addColorStop(0,'#7eaa8b27');
    glaze.addColorStop(.27,'#8eb79a78');
    glaze.addColorStop(.47,'#5c9179d6');
    glaze.addColorStop(.62,'#285948');
    glaze.addColorStop(.81,'#346451');
    glaze.addColorStop(1,'#77917ec2');
    const edge = 96;
    ctx.beginPath();
    for (let i=0;i<=edge;i++) {
      const angle = i*tau/edge;
      const y = yAt(level+.065+.051*Math.sin(angle*4+index*1.5)+.028*Math.cos(angle*7-index));
      if (i) ctx.lineTo(i*width/edge,y);
      else ctx.moveTo(0,y);
    }
    for (let i=edge;i>=0;i--) {
      const angle = i*tau/edge;
      const drip = (.5+.5*Math.cos(angle*7+index*2.08))**5;
      const y = yAt(level-.027-.115*drip-.020*Math.cos(angle*5+index));
      ctx.lineTo(i*width/edge,y);
    }
    ctx.closePath();
    ctx.fillStyle = glaze;
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function makeCeramicTree(anchors,treetop) {
  const canopy = new THREE.Group();
  const map = glazeTexture();
  const ceramic = new THREE.MeshPhysicalMaterial({
    map,roughness:.27,clearcoat:.93,clearcoatRoughness:.145,envMapIntensity:.83,
  });
  const positions = [], uvs = [], indices = [];
  const stride = segments+1;
  for (const [row,[y,radius]] of profile.entries()) {
    for (let index=0;index<=segments;index++) {
      const u = index/segments, angle = u*tau;
      const r = ceramicRadius(y,radius,angle);
      positions.push(r*Math.sin(angle),y,r*Math.cos(angle));
      uvs.push(u,(y-foot)/(tip-foot));
      if (row && index) {
        const d = row*stride+index, c = d-1, b = d-stride, a = b-1;
        indices.push(a,b,c,b,d,c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const normal = new THREE.Vector3(), next = new THREE.Vector3();
  for (let row=0;row<profile.length;row++) {
    const first = row*stride, last = first+segments;
    normal.fromBufferAttribute(normals,first).add(next.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,normal.x,normal.y,normal.z);
    normals.setXYZ(last,normal.x,normal.y,normal.z);
  }
  const form = new THREE.Mesh(geometry,ceramic);
  form.castShadow = form.receiveShadow = true;
  form.userData.ceramic = {segments,rows:profile.length,image:map.image,gloss:true};
  canopy.add(form);

  const star = treetop.clone();
  star.visible = true;
  star.material = new THREE.MeshPhysicalMaterial({
    color:0x39715c,roughness:.25,clearcoat:1,clearcoatRoughness:.13,envMapIntensity:.90,
  });
  star.position.y -= .037;
  star.userData.ceramicStar = true;
  canopy.add(star);

  const points = anchors.map(({tier,angle}) => {
    const y = hangingHeights[tier]+.026*Math.sin(angle*5+tier);
    const row = profile.findIndex(([height]) => height >= y);
    const [beforeY,beforeR] = profile[row-1], [afterY,afterR] = profile[row];
    const radius = THREE.MathUtils.lerp(beforeR,afterR,(y-beforeY)/(afterY-beforeY));
    const r = ceramicRadius(y,radius,angle)+.050;
    return new THREE.Vector3(r*Math.sin(angle),y,r*Math.cos(angle));
  });
  return {canopy,points};
}
