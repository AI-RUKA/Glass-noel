import * as THREE from './vendor/three.module.min.js';

const tau = Math.PI*2;
const segments = 72, rows = 51;
const foot = .52, tip = 3.455;
const profile = [
  [foot,.10],[.58,.60],[.68,1.04],[.83,1.10],[1.05,1.00],[1.36,.88],
  [1.70,.74],[2.05,.60],[2.40,.46],[2.72,.33],[3.03,.21],[3.28,.11],[tip,.009],
];

function generator(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function makeBoughs(tiers) {
  const random = generator(34972);
  return tiers.slice(0,-1).flatMap((tier,index) => {
    const count = Math.max(4,tier.count-2);
    return Array.from({length:count},(_,i) => ({
      angle:(i+.18*index)*tau/count+tier.phase+(random()-.5)*.21,
      y:tier.y+.27*(random()-.5),
      width:.39+.16*random(),
      height:.23+.080*random(),
      loft:(.086+tier.radius*.108)*(.78+.50*random()),
      snowy:random() < .29,
    }));
  });
}

function feltRadius(boughs,y,angle) {
  const row = profile.findIndex(([height]) => height >= y);
  const [low,inner] = profile[Math.max(0,row-1)];
  const [high,outer] = profile[row];
  const radius = row ? THREE.MathUtils.lerp(inner,outer,(y-low)/(high-low)) : outer;
  let loft = 0;
  for (const bough of boughs) {
    const dy = (y-bough.y)/bough.height;
    if (Math.abs(dy)>1.1) continue;
    const delta = Math.atan2(Math.sin(angle-bough.angle),Math.cos(angle-bough.angle));
    const dx = delta/bough.width;
    const spread = Math.max(0,1-dx**2-(dy+.31*dx)**2);
    loft = Math.max(loft,bough.loft*spread**1.65);
  }
  return radius*(1+.024*Math.cos(angle*5+y*3)) + loft;
}

function woolTexture(boughs) {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1024, height = canvas.height = 640;
  const ctx = canvas.getContext('2d');
  const random = generator(87743);
  const wool = ctx.createLinearGradient(0,0,0,height);
  wool.addColorStop(0,'#7d9e80');
  wool.addColorStop(.34,'#5c8168');
  wool.addColorStop(.75,'#496c56');
  wool.addColorStop(1,'#3a5846');
  ctx.fillStyle = wool;
  ctx.fillRect(0,0,width,height);

  function tuft(x,y,r,color,stretch = 1) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(stretch,1);
    const cloud = ctx.createRadialGradient(0,0,r*.10,0,0,r);
    cloud.addColorStop(0,color);
    cloud.addColorStop(1,color.slice(0,7)+'00');
    ctx.fillStyle = cloud;
    ctx.fillRect(-r,-r,2*r,2*r);
    ctx.restore();
  }
  function repeatTuft(x,y,r,color,stretch) {
    tuft(x,y,r,color,stretch);
    if (x < r*stretch) tuft(x+width,y,r,color,stretch);
    if (x > width-r*stretch) tuft(x-width,y,r,color,stretch);
  }

  for (let i=0;i<540;i++) {
    const tint = ['#a5c29e4d','#727f5f50','#294f415b','#bbcb9c40'][i%4];
    tuft(random()*width,random()*height,4+20*random(),tint);
  }
  const atY = y => height*(tip-y)/(tip-foot);
  for (const bough of boughs) {
    const x = THREE.MathUtils.euclideanModulo(bough.angle/tau,1)*width, y = atY(bough.y);
    repeatTuft(x,y+19,23,'#254b39a4',1.36);
    repeatTuft(x-4,y-7,25,'#b2cda384',1.43);
    if (!bough.snowy) continue;
    for (let i=0;i<64;i++) {
      const dx = (random()-.5)*48;
      const cx = THREE.MathUtils.euclideanModulo(x+dx,width);
      const cy = y-16+(random()-.5)*23+dx*.025;
      repeatTuft(cx,cy,4+8*random(),i%3 ? '#f3ebd5a2' : '#e2e5ca85',1.4);
    }
  }

  ctx.lineCap = 'round';
  for (const [color,lineWidth,density] of [
    ['#fffae441',1.0,35],['#edf1d24c',.57,28],['#264e3e57',.60,31],['#e2ecd82a',1.23,48],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i=0;i<width*height/density;i++) {
      const x = random()*width, y = random()*height;
      const angle = random()*tau, length = .8+random()*6.2;
      const dx = Math.cos(angle)*length, dy = Math.sin(angle)*length;
      const curl = (.28+random()*.27)*(i%2 ? 1 : -1);
      ctx.moveTo(x,y);
      ctx.bezierCurveTo(x+dx*.25-dy*curl,y+dy*.25+dx*curl,
        x+dx*.67+dy*curl,y+dy*.67-dx*curl,x+dx,y+dy);
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeNap(boughs) {
  const random = generator(74192);
  const positions = [], colors = [];
  const green = new THREE.Color(0xafc8a5), cream = new THREE.Color(0xfff4dc);
  const sections = boughs.map(bough => {
    const fibers = Array.from({length:36},() => {
      const angle = bough.angle+(random()-.5)*bough.width*1.8;
      const y = THREE.MathUtils.clamp(bough.y+.30*(random()-.5),foot+.04,tip-.03);
      const radius = feltRadius(boughs,y,angle);
      const length = .009+.023*random();
      const lift = (.25+.83*random())*length;
      const x = radius*Math.sin(angle), z = radius*Math.cos(angle);
      const a = [x,y,z];
      const b = [x+Math.sin(angle)*length*.55,y+lift*.39,z+Math.cos(angle)*length*.55];
      const c = [x+Math.sin(angle)*length,y+lift,z+Math.cos(angle)*length];
      const snow = bough.snowy && y>bough.y && Math.abs(angle-bough.angle)<.21;
      const shade = snow ? cream : green;
      positions.push(...a,...b,...b,...c);
      for (let vertex=0;vertex<4;vertex++) colors.push(shade.r,shade.g,shade.b);
      return {a,b,c,snow};
    });
    return {angle:bough.angle,fibers};
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const fibers = new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,opacity:.32,
  }));
  // Only the solid canopy can obscure taps on ornaments.
  fibers.raycast = () => {};
  fibers.userData.woolNap = sections;
  return fibers;
}

export function makeFeltTree(tiers,anchors) {
  const canopy = new THREE.Group();
  const boughs = makeBoughs(tiers);
  const positions = [], uvs = [], indices = [];
  const stride = segments+1;
  for (let row=0;row<rows;row++) {
    const v = row/(rows-1), y = THREE.MathUtils.lerp(foot,tip,v);
    for (let column=0;column<=segments;column++) {
      const u = column/segments, angle = u*tau;
      const radius = feltRadius(boughs,y,angle);
      positions.push(radius*Math.sin(angle),y,radius*Math.cos(angle));
      uvs.push(u,v);
      if (row && column) {
        const d = row*stride+column, c = d-1, b = d-stride, a = b-1;
        indices.push(a,b,c,b,d,c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal = new THREE.Vector3(), other = new THREE.Vector3();
  const normals = geometry.attributes.normal;
  for (let row=0;row<rows;row++) {
    const first = row*stride, last = first+segments;
    normal.fromBufferAttribute(normals,first).add(other.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,normal.x,normal.y,normal.z);
    normals.setXYZ(last,normal.x,normal.y,normal.z);
  }
  const map = woolTexture(boughs);
  const material = new THREE.MeshPhysicalMaterial({
    map,bumpMap:map,bumpScale:.010,roughness:1,envMapIntensity:.14,
    sheen:.56,sheenColor:0xa9c5a0,sheenRoughness:1,
  });
  const form = new THREE.Mesh(geometry,material);
  form.castShadow = form.receiveShadow = true;
  form.userData.yarn = {segments,rows,image:map.image};
  canopy.add(form,makeNap(boughs));
  const ray = new THREE.Raycaster();
  const start = new THREE.Vector3(), inward = new THREE.Vector3();
  const points = anchors.map(({tier,angle}) => {
    const y = tiers[tier].y+.064*Math.sin(angle*4+tier);
    const x = Math.sin(angle), z = Math.cos(angle);
    ray.set(start.set(x*2,y,z*2),inward.set(-x,0,-z));
    const hit = ray.intersectObject(form,false)[0];
    const radius = (hit ? 2-hit.distance : feltRadius(boughs,y,angle))+.058;
    return new THREE.Vector3(radius*x,y,radius*z);
  });
  return {canopy,points};
}

export {makeFeltTree as makeYarnTree};
