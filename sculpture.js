import * as THREE from './vendor/three.module.min.js';
import { addCutout } from './ornament-volume.js';
import { addBallShell, addImageBall } from './ornament-ball.js';

export const definitions = {
  orb: { name: 'ガラス玉', note: 930 },
  star: { name: '金の星', note: 1180 },
  bell: { name: 'ベル', note: 830 },
  snow: { name: '雪の結晶', note: 1430 },
  bow: { name: 'リボン', note: 1050, quiet: true },
  book: { name: '小さな本', note: 705, quiet: true },
};

const gold = new THREE.MeshStandardMaterial({ color: 0xd5ae59, metalness: .72, roughness: .24, envMapIntensity: 1.5 });
const goldBright = new THREE.MeshStandardMaterial({ color: 0xf3d99b, metalness: .66, roughness: .24, envMapIntensity: 1.6 });
const bellMetal = new THREE.MeshStandardMaterial({ color: 0xe2c780, metalness: .82, roughness: .20, envMapIntensity: 1.8 });
const goldDark = new THREE.MeshStandardMaterial({ color: 0x8c632d, metalness: .62, roughness: .27 });
const jade = new THREE.MeshPhysicalMaterial({ color: 0x3a9c79, metalness: .22, roughness: .18, clearcoat: 1, envMapIntensity: 1.5 });
const redGlass = new THREE.MeshPhysicalMaterial({
  color: 0xb23e4d, metalness: .18, roughness: .22, clearcoat: 1,
  clearcoatRoughness: .08, envMapIntensity: 1.64,
});
const pearl = new THREE.MeshPhysicalMaterial({ color: 0xc7eced, metalness: .22, roughness: .19, clearcoat: 1, envMapIntensity: 1.4 });
const cloth = new THREE.MeshPhysicalMaterial({ color: 0x9b2c46, metalness: .10, roughness: .37, sheen: .65, sheenColor: 0xff8690, side: THREE.DoubleSide });
const cream = new THREE.MeshStandardMaterial({ color: 0xe3c797, roughness: .78 });
const trunk = new THREE.MeshStandardMaterial({ color: 0x493426, roughness: .72 });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  return object;
}

function tube(points, radius, material, segments = 12) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 5, false), material);
}

function makeReflectionMap() {
  const pixels = document.createElement('canvas');
  pixels.width = 512;
  pixels.height = 256;
  const ctx = pixels.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#a7afa1');
  gradient.addColorStop(.39, '#284838');
  gradient.addColorStop(.71, '#1b3528');
  gradient.addColorStop(1, '#101a13');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);
  for (const [x, y, radius, color] of [
    [79,128,49,'#77b288'], [146,160,68,'#275d42'], [264,125,59,'#518b6f'],
    [351,149,56,'#85b395'], [437,155,56,'#3c7653'],
  ]) {
    const patch = ctx.createRadialGradient(x,y,0,x,y,radius);
    patch.addColorStop(0,color);
    patch.addColorStop(1,color+'00');
    ctx.fillStyle = patch;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  for (let i=0;i<24;i++) {
    const x = 24+(i*147)%461;
    const y = 108+(i*31)%98;
    ctx.beginPath();
    ctx.moveTo(x-18,y+11);
    ctx.quadraticCurveTo(x-6,y-15,x+17,y-8);
    ctx.strokeStyle = i%3 ? '#3c795e75' : '#a2b7a051';
    ctx.lineWidth = 2+i%4;
    ctx.stroke();
  }
  for (const [x, y, w, h, color] of [
    [21, 51, 26, 86, '#fff6dc'], [54, 53, 4, 75, '#ffebbd'], [162, 16, 82, 58, '#e7eee1'],
    [324, 51, 11, 81, '#d7fff0'], [354, 43, 5, 77, '#f5fff7'], [456, 66, 10, 65, '#fff0c8'],
  ]) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  const texture = new THREE.CanvasTexture(pixels);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

export function lightScene(scene, renderer) {
  const reflections = makeReflectionMap();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(reflections);
  scene.environment = environment.texture;
  scene.environmentIntensity = 1.2;
  reflections.dispose();
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xe0f1e1, 0x233324, 1.06));
  const key = new THREE.DirectionalLight(0xffe5bf, 2.24);
  key.position.set(-3.6,6.7,4.8);
  key.target.position.set(0,1.55,0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-2.35,right:2.35,top:2.5,bottom:-2.4,near:.5,far:13});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00025;
  key.shadow.normalBias = .014;
  key.shadow.radius = 2;
  scene.add(key,key.target);
  for (const [color, intensity, pos] of [
    [0xa6efda, 1.75, [3, 4, -4]], [0xf4f3df, .54, [5, 2, 5]],
  ]) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...pos);
    scene.add(light);
  }
}

function makeStar(radius, inner, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = Math.PI * .5 + Math.PI * i / points;
    const r = i % 2 ? inner : radius;
    const point = [Math.cos(angle) * r, Math.sin(angle) * r];
    if (i === 0) shape.moveTo(...point);
    else shape.lineTo(...point);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: .037, bevelEnabled: true, bevelThickness: .026, bevelSize: .021, bevelSegments: 2,
  });
  geometry.translate(0, 0, -.0185);
  return geometry;
}

const starShape = makeStar(.169, .081);
const postShape = new THREE.CylinderGeometry(.047, .05, .052, 16);
const gemBall = new THREE.SphereGeometry(.139, 20, 14);
const orbRing = new THREE.TorusGeometry(.139, .007, 6, 24);
const bellShape = new THREE.LatheGeometry([
  [.019,.137], [.054,.12], [.076,.084], [.086,.031], [.105,-.056], [.145,-.119],
  [.145,-.135], [.13,-.14], [.127,-.12], [.089,-.057], [.073,.027], [.06,.078], [.044,.105], [.015,.126],
].map(p => new THREE.Vector2(...p)), 28);
const tinySphere = new THREE.SphereGeometry(.023, 10, 8);
const bellRim = new THREE.TorusGeometry(.134, .012, 8, 24);
const rod = new THREE.BoxGeometry(.018, .143, .027);
const twig = new THREE.BoxGeometry(.012, .055, .018);
const gemCenter = new THREE.OctahedronGeometry(.046);
const starCenter = new THREE.OctahedronGeometry(.058);
const bookCover = new THREE.BoxGeometry(.222,.28,.032);
const bookPages = new THREE.BoxGeometry(.201,.248,.052);
const bookSpine = new THREE.CylinderGeometry(.038,.038,.28,12);
const bookRule = new THREE.BoxGeometry(.157,.006,.006);
const bookStamp = makeStar(.053,.025,4);

function makeBowLoop() {
  const shape = new THREE.Shape();
  shape.moveTo(-.014, 0);
  shape.bezierCurveTo(-.074, .078, -.121, .101, -.166, .077);
  shape.bezierCurveTo(-.199, .057, -.187, -.036, -.145, -.049);
  shape.bezierCurveTo(-.104, -.06, -.055, -.029, -.014, 0);
  const hole = new THREE.Path();
  hole.moveTo(-.038, .008);
  hole.bezierCurveTo(-.074, -.015, -.115, -.027, -.144, -.019);
  hole.bezierCurveTo(-.158, -.014, -.168, .04, -.152, .05);
  hole.bezierCurveTo(-.122, .064, -.081, .043, -.038, .008);
  shape.holes.push(hole);
  const loop = new THREE.ExtrudeGeometry(shape, {depth: .04, bevelEnabled: true, bevelThickness: .011, bevelSize: .007, bevelSegments: 2});
  loop.translate(0, 0, -.02);
  return loop;
}

function makeRibbonTail() {
  const shape = new THREE.Shape();
  shape.moveTo(.005, -.006);
  shape.bezierCurveTo(-.03, -.052, -.065, -.122, -.086, -.169);
  shape.lineTo(-.092, -.135);
  shape.lineTo(-.13, -.156);
  shape.bezierCurveTo(-.112, -.091, -.068, -.026, -.026, .004);
  return new THREE.ShapeGeometry(shape);
}

const bowLoop = makeBowLoop();
const bowTail = makeRibbonTail();

export function makeOrnament(kind, custom, onReady, shape) {
  const group = new THREE.Group();
  group.userData.ornament = kind;
  if (kind === 'orb') {
    addBallShell(group,gemBall,redGlass);
    group.add(mesh(postShape, gold, 0, .146));
    const longitude = mesh(orbRing, goldBright);
    longitude.rotation.y = Math.PI / 3;
    const other = mesh(orbRing, goldBright);
    other.rotation.y = -Math.PI / 3;
    const equator = mesh(orbRing, gold);
    equator.rotation.x = Math.PI / 2;
    group.add(longitude, other, equator);
  } else if (kind === 'star') {
    group.add(mesh(starShape, goldBright));
    group.add(mesh(starCenter, pearl, 0, 0, .042));
  } else if (kind === 'bell') {
    group.add(mesh(bellShape, bellMetal), mesh(postShape, gold, 0, .143), mesh(tinySphere, goldDark, 0, -.126));
    const rim = mesh(bellRim, gold, 0, -.121);
    rim.rotation.x = Math.PI / 2;
    group.add(rim);
  } else if (kind === 'snow') {
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = i * Math.PI / 3;
      arm.add(mesh(rod, pearl, 0, .088));
      const left = mesh(twig, pearl, -.024, .102);
      const right = mesh(twig, pearl, .024, .102);
      left.rotation.z = .8;
      right.rotation.z = -.8;
      arm.add(left, right, mesh(tinySphere, pearl, 0, .163));
      group.add(arm);
    }
    group.add(mesh(gemCenter, goldBright));
  } else if (kind === 'bow') {
    const left = mesh(bowLoop, cloth);
    const right = mesh(bowLoop, cloth);
    right.scale.x = -1;
    const tail = mesh(bowTail, cloth, 0, 0, -.012);
    const other = mesh(bowTail, cloth, 0, 0, -.017);
    other.scale.x = -.85;
    other.rotation.z = -.12;
    const knot = mesh(tinySphere, goldBright);
    knot.scale.set(1.25,1.2,.85);
    group.add(left,right,tail,other,knot);
  } else if (kind === 'book') {
    group.add(mesh(bookCover, jade, 0,0,.043), mesh(bookCover, jade, 0,0,-.043),
      mesh(bookPages, cream,.004), mesh(bookSpine, jade,-.108));
    for (const sign of [-1, 1]) {
      group.add(mesh(bookRule, goldBright, .005, .108, .061 * sign), mesh(bookRule, goldBright, .005, -.108, .061 * sign));
      group.add(mesh(bookStamp, goldBright, .008, 0, .069 * sign));
    }
  } else if (custom && shape === 'ball') {
    addImageBall(group,custom,onReady);
    const cap = mesh(postShape,goldBright,0,.167);
    cap.scale.set(.7,.72,.7);
    group.add(cap);
  } else if (custom) {
    addCutout(group,custom,onReady);
  }
  if (!custom) group.traverse(object => {
    if (object.isMesh) object.receiveShadow = true;
  });
  return group;
}

function spineY(t,rise,tip) {
  return -rise * Math.sin(Math.PI*t*.83) + tip*t**3;
}

function branchSpine(length, width, rise, tipOffset) {
  const positions = [];
  const indices = [];
  const rings = 9;
  const facets = 6;
  for (let step = 0; step <= rings; step++) {
    const t = step / rings;
    const spread = width * Math.sin(Math.PI * t) ** .7 * (1.18 - .44 * t) + .002;
    const y = spineY(t,rise,tipOffset);
    for (let side = 0; side < facets; side++) {
      const angle = side / facets * Math.PI * 2;
      positions.push(spread * Math.cos(angle), y + spread * .57 * Math.sin(angle), t * length);
    }
  }
  for (let row = 0; row < rings; row++) {
    for (let side = 0; side < facets; side++) {
      const a = row * facets + side;
      const b = row * facets + (side + 1) % facets;
      indices.push(a, b, a + facets, b, b + facets, a + facets);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.userData.needle = {rings,facets};
  return geometry;
}

function glass(color, emissive) {
  return new THREE.MeshPhysicalMaterial({
    color, emissive, emissiveIntensity:.065, roughness:.30, metalness:.10, clearcoat: .80,
    clearcoatRoughness:.18, transmission:.11, thickness:.13, ior:1.46, envMapIntensity:1.03,
    side: THREE.DoubleSide,
  });
}

const emerald = [
  glass(0x216043, 0x0a3c24), glass(0x185139, 0x0a3a27), glass(0x337958, 0x10543b),
  glass(0x296f4e, 0x124730), glass(0x24604d, 0x104032),
];
export const firPalette = ['#133e2d','#205a41','#2f7352','#408c63','#5ca67a','#86be96'];
const needleColors = firPalette.map(color => new THREE.Color(color));
const needleMaterial = new THREE.MeshPhysicalMaterial({
  vertexColors:true, side:THREE.DoubleSide, roughness:.49, clearcoat:.36,
  clearcoatRoughness:.25, envMapIntensity:.86,
});
const fanAngles = [-.24,.04,.32];

function addSprig(parent,options,useWebGL) {
  const {length,width,rise,tip,shade,seed,interior=0,x=0,y=0,z=0,angle=0,tilt=0} = options;
  const sprig = new THREE.Group();
  sprig.position.set(x,y,z);
  sprig.rotation.set(tilt,angle,0,'YXZ');
  const spine = branchSpine(length,width*(.58+interior*.14),rise,tip);
  const fronds = firPalette.map(() => []);
  const positions = [];
  const colors = [];
  const clusterCount = Math.round(4 + length * 7);
  for (let i=0;i<clusterCount;i++) {
    const shift = Math.sin(seed*4.11+i*7.79);
    const t = (i+1.6+shift*.26)/(clusterCount+1.8);
    const center = spineY(t,rise,tip);
    const size = (width*2.05+length*.041+.014) * Math.sin(Math.PI*t)**.45;
    for (const sign of [-1,1]) {
      const phase = Math.sin(seed*2.9+i*5.29+sign*1.83);
      const count = i%3 || length < .27 ? 2 : 3;
      for (let needle=0;needle<count;needle++) {
        const fanning = fanAngles[needle]+phase*.23;
        const reach = size*(.81+phase*.23+needle*.11);
        const root = new THREE.Vector3(sign*width*.13,center,t*length+needle*size*.12);
        const end = new THREE.Vector3(
          root.x+sign*reach*(.76+fanning),
          center+reach*(-.12+phase*.26+needle*.36),
          Math.min(length*1.015,root.z+reach*(.74-fanning*.48)),
        );
        const middle = root.clone().lerp(end,.59);
        middle.y += reach*.076;
        const exposure = t*.56+(1-interior)*.28+(phase+1)*.12;
        const band = Math.min(5,Math.floor(exposure*6));
        const breadth = Math.max(.0028,reach*(needle === 0 ? .088 : .068));
        if (!useWebGL) {
          fronds[band].push({root,middle,end,breadth});
          continue;
        }
        const left = middle.clone().add(new THREE.Vector3(-breadth,-breadth*.29,0));
        const right = middle.clone().add(new THREE.Vector3(breadth,-breadth*.29,0));
        const ridge = middle.clone().add(new THREE.Vector3(0,breadth*.57,0));
        const baseColor = needleColors[Math.max(0,band-2)];
        const color = needleColors[band];
        for (const v of [root,left,ridge,root,ridge,right,left,end,ridge,ridge,end,right]) {
          positions.push(v.x,v.y,v.z);
          const tint = v === root ? baseColor : color;
          colors.push(tint.r,tint.g,tint.b);
        }
      }
    }
  }
  spine.userData.needle.fronds = fronds;
  spine.userData.needle.interior = interior;
  sprig.add(mesh(spine,emerald[shade]));
  if (useWebGL) {
    const tips = new THREE.BufferGeometry();
    tips.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    tips.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    tips.computeVertexNormals();
    sprig.add(mesh(tips,needleMaterial));
  }
  parent.add(sprig);
}

function batchCanopy(canopy) {
  // The canopy rotates as one object, so WebGL only needs one mesh per material.
  const parts = new Map();
  const point = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  canopy.updateMatrixWorld(true);
  canopy.traverse(object => {
    if (!object.isMesh) return;
    const {geometry,material,matrixWorld} = object;
    if (!parts.has(material)) parts.set(material,{positions:[],normals:[],colors:[],indices:[]});
    const {positions,normals,colors,indices} = parts.get(material);
    const offset = positions.length/3;
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const color = geometry.attributes.color;
    normalMatrix.getNormalMatrix(matrixWorld);
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(matrixWorld);
      positions.push(point.x,point.y,point.z);
      point.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
      normals.push(point.x,point.y,point.z);
      if (color) colors.push(color.getX(i),color.getY(i),color.getZ(i));
    }
    if (geometry.index) {
      for (const index of geometry.index.array) indices.push(index + offset);
    } else {
      for (let i=0;i<position.count;i++) indices.push(i+offset);
    }
    geometry.dispose();
  });
  canopy.clear();
  for (const [material,{positions,normals,colors,indices}] of parts) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    if (colors.length) geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    const part = mesh(geometry,material);
    part.castShadow = true;
    part.receiveShadow = true;
    canopy.add(part);
  }
}

export function makeTree(useWebGL = false) {
  const tree = new THREE.Group();
  const canopy = new THREE.Group();
  const anchors = [];
  const branchMarkers = new THREE.Group();
  const anchorGeometry = new THREE.SphereGeometry(.034, 9, 7);
  const anchorMaterial = new THREE.MeshBasicMaterial({color:0xffe1a0,depthTest:false,depthWrite:false});
  const socketGeometry = new THREE.SphereGeometry(.073, 10, 8);
  const socketMaterial = new THREE.MeshBasicMaterial({color:0xffffff,colorWrite:false,depthWrite:false});
  const canopyLift = .17;
  const stalk = mesh(new THREE.CylinderGeometry(.028,.103,3.05+canopyLift,13),trunk,0,1.69+canopyLift/2);
  stalk.castShadow = stalk.receiveShadow = true;
  stalk.userData.canvasPart = 'trunk';
  tree.add(stalk);
  const tiers = [
    {y:.57, radius:1.39, count:11, phase:.12},
    {y:.94, radius:1.24, count:10, phase:.4},
    {y:1.30, radius:1.09, count:9, phase:.16},
    {y:1.66, radius:.91, count:8, phase:.46},
    {y:2.03, radius:.72, count:7, phase:.20},
    {y:2.39, radius:.55, count:6, phase:.46},
    {y:2.72, radius:.38, count:5, phase:.1},
    {y:3.01, radius:.24, count:4, phase:.4},
  ].map(tier => ({...tier,y:tier.y+canopyLift}));
  for (const [tierIndex, tier] of tiers.entries()) {
    const {y, radius, count, phase} = tier;
    const fullness = 1-tierIndex/(tiers.length-1);
    for (let i=0;i<count;i++) {
      const seed = i+count*tierIndex;
      const angle = i/count*Math.PI*2+phase+.088*Math.sin(seed*5.13+tierIndex);
      const branch = new THREE.Group();
      const variance = 1+.113*Math.sin(seed*4.83)+.057*Math.cos(seed*1.72+tierIndex);
      const length = Math.min(1.46,radius*variance);
      const baseY = y+(.041+fullness*.043)*Math.sin(seed*2.3+tierIndex);
      branch.rotation.y = angle;
      branch.position.y = baseY;
      const shade = (i*2+tierIndex)%emerald.length;
      const width = .023+radius*.049;
      const rise = .071+radius*.062;
      const tipHeight = -.031+.046*Math.sin(seed*3.69);
      const tip = tipHeight+rise*Math.sin(Math.PI*.83);
      addSprig(branch,{length,width,rise,tip,shade,seed},useWebGL);
      const offshoots = tierIndex < 3 ? 5 : tierIndex < 6 ? 4 : 2;
      for (let j=0;j<offshoots;j++) {
        const sign = (i+j)%2 ? 1 : -1;
        const variation = Math.sin(seed*3.16+j*2.62);
        const reach = [.68,.57,.47,.36,.24][j]+variation*.075;
        const start = [.13,.23,.38,.49,.67][j]+variation*.023;
        addSprig(branch,{
          length:length*reach,width:width*(.64+.11*fullness),
          rise:.022+radius*.029,tip:.029+variation*.028,
          shade:(shade+j+1)%emerald.length,seed:seed*2+j,
          x:sign*width*.12,y:spineY(start,rise,tip),z:length*start,
          angle:sign*(.54+.23*variation+j*.061),tilt:-.12-.23*Math.sin(seed+j),
          interior:j<2 ? .49 : .15,
        },useWebGL);
      }
      canopy.add(branch);

      if (tierIndex < 7) {
        const tipPoint = new THREE.Vector3(0,spineY(.97,rise,tip),length*.97)
          .applyAxisAngle(new THREE.Vector3(0,1,0),angle);
        tipPoint.y += baseY;
        const marker = mesh(anchorGeometry,anchorMaterial,tipPoint.x,tipPoint.y,tipPoint.z);
        marker.renderOrder = 4;
        marker.userData.canvasPart = 'marker';
        const socket = mesh(socketGeometry,socketMaterial,tipPoint.x,tipPoint.y,tipPoint.z);
        socket.userData.anchor = anchors.length;
        branchMarkers.add(marker,socket);
        anchors.push({point:tipPoint,angle,marker,socket,tier:tierIndex});
      }
    }
    const innerCount = tierIndex < 4 ? 8 : 5;
    for (let j=0;j<innerCount;j++) {
      const variation = Math.sin(j*3.32+tierIndex*2.06);
      addSprig(canopy,{
        length:radius*(.51+variation*.15+fullness*.08),width:.032+radius*.048,
        rise:.016+radius*.028,tip:.025+variation*.033,
        shade:(j+tierIndex+1)%emerald.length,seed:j+3*tierIndex,
        y:y+.092+.101*Math.sin(j*1.86+tierIndex),
        angle:phase+j*2*Math.PI/innerCount+.24+variation*.21,tilt:-.36-.18*Math.cos(j*5.1),
        interior:.94,
      },useWebGL);
    }
  }
  if (useWebGL) batchCanopy(canopy);
  tree.add(canopy);
  const top = mesh(makeStar(.23,.108), goldBright,0,3.42+canopyLift);
  top.rotation.y = .13;
  top.userData.canvasPart = 'treetop';
  const topSupport = mesh(new THREE.CylinderGeometry(.018,.035,.23,10),gold,0,3.19+canopyLift);
  tree.add(top,topSupport,branchMarkers);
  branchMarkers.visible = false;
  return {tree,anchors,branchMarkers,stalk,canopy,tiers,top,topSupport};
}

function woodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0,0,0,64);
  bg.addColorStop(0,'#785447');
  bg.addColorStop(.28,'#a27357');
  bg.addColorStop(.67,'#865844');
  bg.addColorStop(1,'#4e332c');
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,512,64);
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    const y = ((i * 137) % 71) - 4;
    const wave = Math.sin(i * 2.1) * 3;
    ctx.moveTo(0,y);
    ctx.bezierCurveTo(146,y+wave,338,y-wave,512,y);
    ctx.strokeStyle = i % 4 ? '#4d241c45' : '#f8c18e64';
    ctx.lineWidth = .38 + (i % 4) * .18;
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function makeStand() {
  const stand = new THREE.Group();
  stand.userData.canvasPart = 'stand';
  const side = new THREE.MeshStandardMaterial({map:woodTexture(),roughness:.57});
  const surface = new THREE.MeshStandardMaterial({color:0xa27456,roughness:.64});
  const bottom = new THREE.MeshStandardMaterial({color:0x583a30,roughness:.65});
  stand.add(mesh(new THREE.CylinderGeometry(1.12,1.12,.139,80),[side,surface,bottom],0,.069));
  stand.add(mesh(new THREE.CylinderGeometry(1.06,1.12,.038,80),[side,surface,bottom],0,.157));
  stand.add(mesh(new THREE.CylinderGeometry(1.127,1.092,.029,80),[bottom,bottom,bottom],0,.006));
  for (const [r,y,material] of [[1.113,.126,goldDark],[1.107,.031,goldDark],[.306,.181,gold],[.274,.182,goldDark]]) {
    const trim = mesh(new THREE.TorusGeometry(r,.0065,7,80),material,0,y);
    trim.rotation.x = -Math.PI / 2;
    stand.add(trim);
  }
  stand.traverse(object => {
    if (object.isMesh) object.receiveShadow = true;
  });
  return stand;
}

export function makeHanging(kind, anchor, custom, onReady, shape) {
  const pivot = new THREE.Group();
  pivot.position.copy(anchor.point);
  pivot.rotation.y = anchor.angle;
  const swing = new THREE.Group();
  const threadLength = .104;
  swing.userData.canvasPart = 'thread';
  const thread = mesh(new THREE.CylinderGeometry(.009,.007,threadLength,8),goldBright,0,-threadLength/2);
  swing.add(thread);
  const hoop = mesh(new THREE.TorusGeometry(.025,.0056,5,14),goldBright,0,-.028);
  swing.add(hoop);
  const body = makeOrnament(kind,custom,onReady,shape);
  const cutout = body.userData.cutout;
  const bodyDepth = .036;
  const bounds = cutout ? new THREE.Box3() : new THREE.Box3().setFromObject(body,true);
  const hangingBounds = () => {
    if (cutout) {
      const {left,right,bottom,top} = cutout.bounds;
      bounds.min.set(left,bottom,-cutout.depth/2);
      bounds.max.set(right,top,cutout.depth/2);
    }
    return bounds;
  };
  const hanger = cutout?.hanger ?? new THREE.Vector3(0,bounds.max.y-.008,0);
  const hangingHeight = () => Math.min(-.258,-.062-hanger.y*body.scale.x);
  const hitShape = cutout ? new THREE.BoxGeometry(1,1,1) : new THREE.SphereGeometry(.166,12,10);
  const hit = mesh(hitShape,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
  swing.add(body,hit);
  pivot.add(swing);
  const origin = new THREE.Vector3(0,-.022,0);
  const end = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const up = new THREE.Vector3(0,1,0);
  swing.userData.threadEnd = end;
  let clearance = 0;
  function updateThread() {
    const scale = body.scale.x;
    body.position.y = hangingHeight()+Math.sin(pivot.rotation.x)*clearance;
    body.position.z = bodyDepth+Math.cos(pivot.rotation.x)*clearance;
    body.updateMatrix();
    if (cutout) {
      const {left,right,bottom,top} = cutout.bounds;
      hit.position.set((left+right)/2,(top+bottom)/2,0).applyMatrix4(body.matrix);
      hit.rotation.copy(body.rotation);
      hit.scale.set(Math.max(.13,(right-left)*scale+.063),
        Math.max(.13,(top-bottom)*scale+.063),Math.max(.09,cutout.depth*scale+.054));
    } else {
      hit.position.copy(body.position);
      hit.scale.setScalar(Math.max(.83,scale));
    }
    end.copy(hanger).applyMatrix4(body.matrix);
    direction.subVectors(origin,end);
    thread.position.lerpVectors(origin,end,.5);
    thread.scale.y = direction.length()/threadLength;
    thread.quaternion.setFromUnitVectors(up,direction.normalize());
  }
  function setClearance(distance) {
    clearance = distance;
    updateThread();
  }
  return {pivot,swing,body,hit,bodyDepth,hangingBounds,hangingHeight,setClearance,updateThread,
    velocity:0,angle:0,twist:0,twistVelocity:0};
}

export function makeShadow() {
  const source = document.createElement('canvas');
  source.width = source.height = 128;
  const ctx = source.getContext('2d');
  const gradient = ctx.createRadialGradient(64,64,12,64,64,63);
  gradient.addColorStop(0,'#020908ce');
  gradient.addColorStop(.55,'#02090896');
  gradient.addColorStop(1,'#02090800');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  const shadow = mesh(new THREE.PlaneGeometry(4.3,3.9), new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(source),transparent:true,depthWrite:false,
  }),0,-.018);
  shadow.rotation.x = -Math.PI / 2;
  shadow.userData.canvasPart = 'shadow';
  return shadow;
}
