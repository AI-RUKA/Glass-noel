import * as THREE from './vendor/three.module.min.js';
import { createCanvasRenderer } from './canvas-renderer.js?v=ornament-clearance';
import { getOrnamentClearance, measureCanopy } from './canopy-clearance.js';
import { openOrnamentStorage } from './ornament-storage.js';
import { makeGiftBoxes, restoreGiftWallpapers } from './gift-boxes.js?v=gift-arrangement';
import { definitions, lightScene, makeOrnament, makeTree, makeStand, makeHanging, makeShadow } from './sculpture.js?v=ornament-clearance';
import { makeFeltTree } from './yarn-tree.js?v=needle-felt-boughs';
import { makeGlassTree } from './glass-tree.js?v=three-tier-crystal-star';
import { makeCeramicTree } from './ceramic-tree.js?v=ceramic-tree-star';
import { makePaperTree } from './paper-tree.js?v=origami-tree';

const el = id => document.getElementById(id);
const canvas = el('tree-canvas');
const stage = el('stage');
const loadMessage = el('load-message');
const legacyStorageKey = 'glass-noel-tree-v1';
const storageKey = 'glass-noel-layout-v2';
const maxZoom = 2.5;
const zoomStep = 1.25;
const minOrnamentScale = .55;
const maxOrnamentScale = 1.6;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaultPlacements = [
  {anchor:10, kind:'book'}, {anchor:1, kind:'orb'}, {anchor:17, kind:'bell'},
  {anchor:25, kind:'snow'}, {anchor:31, kind:'bow'}, {anchor:37, kind:'star'},
  {anchor:0, kind:'bell'}, {anchor:43, kind:'orb'}, {anchor:7, kind:'book'},
  {anchor:19, kind:'orb'}, {anchor:51, kind:'snow'}, {anchor:47, kind:'star'},
];
const treeStyleLabels = {
  fir:'回して飾れるエメラルド色のガラスのクリスマスツリー',
  yarn:'回して飾れる羊毛フェルトのクリスマスツリー',
  glass:'回して飾れる淡い青緑のガラス細工のクリスマスツリー',
  ceramic:'回して飾れる釉薬の陶器のクリスマスツリー',
  paper:'回して飾れる和紙の折り紙クリスマスツリー',
};

start().catch(error => {
  loadMessage.textContent = '3D表示を初期化できませんでした。WebGLに対応したブラウザで開いてください。';
  for (const button of document.querySelectorAll('button')) button.disabled = true;
  console.error(error);
});

async function start() {
  const options = {antialias:true, alpha:true, powerPreference:'high-performance'};
  const context = canvas.getContext('webgl2',options);
  const renderer = context
    ? new THREE.WebGLRenderer({canvas, context, ...options})
    : createCanvasRenderer(canvas);
  const displayRatio = Math.min(devicePixelRatio || 1, 1.6);
  renderer.setPixelRatio(displayRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.11;
  renderer.transmissionResolutionScale = .6;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2.2,2.2,2.2,-2.2,.1,30);
  camera.position.set(0,3.31,8.4);
  camera.lookAt(0,1.86,0);
  if (context) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    lightScene(scene,renderer);
  }
  const {tree,anchors,branchMarkers,stalk,canopy,tiers,top,topSupport} = makeTree(Boolean(context));
  const stand = makeStand();
  const shadow = makeShadow();
  scene.add(tree,stand,shadow);

  const legacy = readSaved(legacyStorageKey);
  const layout = readSaved(storageKey);
  const saved = layout ?? legacy;
  let treeStyle = Object.hasOwn(treeStyleLabels,saved?.treeStyle) ? saved.treeStyle : 'fir';
  const inheritedPlacements = Array.isArray(saved?.placements) ? saved.placements : defaultPlacements;
  let placementsByStyle = Object.fromEntries(Object.keys(treeStyleLabels).map(style => [
    style, savedStylePlacements(saved,style) ?? inheritedPlacements,
  ]));
  const changedStyles = new Set();
  const treeStyles = new Map([['fir',{canopy,points:anchors.map(anchor => anchor.point.clone()),lean:0}]]);
  const makeStyle = {
    yarn:() => makeFeltTree(tiers,anchors),
    glass:() => makeGlassTree(anchors,top),
    ceramic:() => makeCeramicTree(anchors,top),
    paper:() => makePaperTree(anchors,top),
  };
  const styleSelect = el('tree-style');
  let visibleCanopy = canopy;
  const gifts = makeGiftBoxes(saved?.gifts);
  const giftSurfaces = gifts.map(gift => gift.surface);
  let giftCount = Number.isInteger(saved?.giftCount) ? THREE.MathUtils.clamp(saved.giftCount,1,gifts.length) : 4;
  let giftsVisible = saved?.giftsVisible !== false;
  scene.add(...gifts.map(gift => gift.group));
  paintGifts();
  let deletedImages = new Set(Array.isArray(layout?.deletedImages) ? layout.deletedImages : []);
  let embeddedImages = savedImages(layout);
  const custom = new Map([...savedImages(legacy),...embeddedImages].map(image => [image.id,image]));
  const [imageStorage] = await Promise.all([
    openOrnamentStorage().catch(() => null),
    restoreGiftWallpapers(gifts,saved?.gifts),
  ]);
  for (const {id,name,width,height,blob} of imageStorage?.images ?? []) {
    if (deletedImages.has(id)) imageStorage.remove(id).catch(() => {});
    else custom.set(id,{id,name,width,height,url:URL.createObjectURL(blob)});
  }
  purgeDeletedLegacyImages(legacy);
  const ornaments = new Map();
  const missingImages = new Map();
  let rotationTarget = Number.isFinite(saved?.rotation) ? saved.rotation : .32;
  let muted = saved?.muted === true;
  let pending = null;
  let selection = null;
  let selectedGift = null;
  let moveFrom = null;
  let editing = false;
  let organizing = false;
  const activePointers = new Map();
  const view = {zoom:1, x:0, y:0};
  const sizeSlider = el('size-slider');
  const ballColorInput = el('ball-color');
  const resetBallColor = el('reset-ball-color');
  const editor = el('ornament-editor');
  const giftCountInput = el('gift-count');
  const giftTarget = el('gift-target');
  const giftPattern = el('gift-pattern');
  const giftColor = el('gift-color');
  const pickWallpaper = el('pick-gift-wallpaper');
  const removeWallpaper = el('remove-gift-wallpaper');
  let wallpaperTarget = null;
  let wallpaperLoading = false;
  const modeToggle = el('mode-toggle');
  const catalog = el('controls');
  const catalogToggle = el('catalog-toggle');
  const catalogClose = el('catalog-close');
  const organizeButton = el('organize-materials');
  const deleteDialog = el('delete-image');
  let pointer = null;
  let pinch = null;
  let audio;
  let frame = 0;
  let lastTime = 0;
  let lastStatusTimer;
  let audienceTimers = [];
  let saveTimer;
  let dirty = true;
  let exportInProgress = false;
  const thumbnails = makeThumbnails();
  const ray = new THREE.Raycaster();
  const coordinates = new THREE.Vector2();
  const projection = new THREE.Vector3();

  tree.rotation.y = rotationTarget;
  paintTreeStyle();
  restorePlacements();

  const dust = el('dust');
  for (let index = 0; index < 30; index++) {
    const point = document.createElement('i');
    const size = index % 8 === 0 ? 2 : 1;
    point.style.cssText = `left:${(index * 71.17 + 8) % 100}%;top:${(index * 41.73 + 5) % 87}%;width:${size}px;height:${size}px;opacity:${.14 + (index % 6) * .065}`;
    dust.append(point);
  }

  paintSound();
  paintTiles();
  paintState();
  resize();
  new ResizeObserver(resize).observe(stage);

  styleSelect?.addEventListener('change', () => {
    const nextStyle = Object.hasOwn(treeStyleLabels,styleSelect.value) ? styleSelect.value : 'fir';
    if (nextStyle === treeStyle) return;
    rememberPlacements();
    if (!changedStyles.has(nextStyle)) {
      const latest = savedStylePlacements(readSaved(storageKey),nextStyle);
      if (latest) placementsByStyle[nextStyle] = latest;
    }
    for (const timer of audienceTimers) clearTimeout(timer);
    audienceTimers = [];
    for (const item of ornaments.values()) disposeHanging(item);
    ornaments.clear();
    missingImages.clear();
    pending = moveFrom = selection = selectedGift = null;
    treeStyle = nextStyle;
    paintTreeStyle();
    restorePlacements();
    paintState();
    setStatus(missingImages.size ? '一部の飾りの画像を読み込めませんでした。ページを開き直してみてね。' : '');
    persist();
  });
  modeToggle.addEventListener('change', () => {
    editing = modeToggle.checked;
    if (editing) paintState();
    else {
      setCatalogOpen(false,modeToggle);
      clearSelection();
    }
  });
  catalogToggle.addEventListener('click', () => setCatalogOpen(catalog.hidden));
  catalogClose.addEventListener('click', () => setCatalogOpen(false));
  window.addEventListener('hashchange',openLinkedCatalog);
  organizeButton.addEventListener('click', () => {
    organizing = !organizing;
    clearSelection();
  });
  el('show-gifts').addEventListener('click', () => setGiftsVisible(true));
  el('hide-gifts').addEventListener('click', () => setGiftsVisible(false));
  giftCountInput.addEventListener('change', () => {
    giftCount = THREE.MathUtils.clamp(Number(giftCountInput.value),1,gifts.length);
    paintGifts();
    chooseGift(Math.min(selectedGift,giftCount-1));
    persist();
  });
  giftTarget.addEventListener('change', () => chooseGift(Number(giftTarget.value)));
  giftPattern.addEventListener('change', changeGiftPaper);
  giftColor.addEventListener('input', changeGiftPaper);
  giftColor.addEventListener('change', changeGiftPaper);
  pickWallpaper.addEventListener('click', () => {
    wallpaperTarget = gifts[selectedGift];
    el('gift-wallpaper').click();
  });
  el('gift-wallpaper').addEventListener('change', importGiftWallpaper);
  removeWallpaper.addEventListener('click', () => setGiftWallpaper(gifts[selectedGift],null));
  el('sound').addEventListener('click', () => {
    muted = !muted;
    if (!muted) playChime('star', .7);
    paintSound();
    persist();
  });
  el('upload').addEventListener('click', () => el('file').click());
  el('file').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const upload = el('upload');
    upload.disabled = true;
    try {
      await importImage(file);
    } finally {
      upload.disabled = false;
    }
  });
  el('place-front').addEventListener('click', placeOnFrontBranch);
  el('cancel-placement').addEventListener('click', () => {
    setPending(null);
    canvas.focus({preventScroll:true});
  });
  sizeSlider.addEventListener('input', () => sizeSelected(Number(sizeSlider.value)/100));
  ballColorInput.addEventListener('input', () => setSelectedBallColor(ballColorInput.value));
  ballColorInput.addEventListener('change', () => setSelectedBallColor(ballColorInput.value));
  resetBallColor.addEventListener('click', () => setSelectedBallColor());
  el('move').addEventListener('click', () => {
    const item = ornaments.get(selection);
    if (!item) return;
    moveFrom = selection;
    pending = item.kind;
    paintState();
    canvas.focus({preventScroll:true});
  });
  el('remove').addEventListener('click', () => {
    removeOrnament(selection);
    canvas.focus({preventScroll:true});
  });
  el('shape-cutout').addEventListener('click', () => setSelectedShape('cutout'));
  el('shape-ball').addEventListener('click', () => setSelectedShape('ball'));
  el('close-editor').addEventListener('click', () => {
    clearSelection();
    canvas.focus({preventScroll:true});
  });
  el('export').addEventListener('click', exportPng);
  el('confirm-delete-image').addEventListener('click', () => {
    if (!deleteDialog.open || !deleteImage(deleteDialog.dataset.image)) return;
    deleteDialog.close();
    (organizeButton.disabled ? el('upload') : organizeButton).focus({preventScroll:true});
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('wheel', onWheel, {passive:false});
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('keydown', handleStageKeys);
  window.addEventListener('pagehide', () => {
    if (saveTimer || changedStyles.size) saveNow();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    loadMessage.textContent = '3D表示が一時停止しました。';
    loadMessage.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    loadMessage.hidden = true;
    requestRender();
  });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || deleteDialog.open) return;
    if (!catalog.hidden) setCatalogOpen(false);
    else if (pending || selection !== null || selectedGift !== null) {
      clearSelection();
    }
  });
  openLinkedCatalog();
  loadMessage.hidden = true;
  if (missingImages.size) setStatus('一部の飾りの画像を読み込めませんでした。ページを開き直してみてね。');
  requestRender();

  function readSaved(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function savedImages(state) {
    return Array.isArray(state?.custom)
      ? state.custom.filter(image => image?.id && image.url && image.width && image.height && !deletedImages.has(image.id))
      : [];
  }

  function savedStylePlacements(state,style) {
    const placements = state?.placementsByStyle?.[style];
    return Array.isArray(placements) ? placements : undefined;
  }

  function restorePlacements() {
    for (const data of placementsByStyle[treeStyle]) {
      if (!anchors[data?.anchor] || isOccupied(data.anchor) || deletedImages.has(data.kind)) continue;
      if (Object.hasOwn(definitions,data.kind) || custom.has(data.kind)) {
        addOrnament(data.anchor,data.kind,Number.isFinite(data.scale) ? data.scale : 1,data.shape,data.ballColor);
      } else if (typeof data.kind === 'string' && data.kind.startsWith('custom-')) {
        missingImages.set(data.anchor,data);
      }
    }
  }

  function persist(placementsChanged = false) {
    if (placementsChanged) changedStyles.add(treeStyle);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 160);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    try {
      writeLayout(embeddedImages);
    } catch {
      setStatus('自動保存できませんでした。この画面では引き続き遊べます。');
    }
  }

  function rememberPlacements() {
    if (!changedStyles.has(treeStyle)) return;
    placementsByStyle[treeStyle] = [
      ...missingImages.values(),
      ...Array.from(ornaments,([anchor,item]) => ({
        anchor,kind:item.kind,scale:item.scale,shape:item.shape,ballColor:item.ballColor,
      })),
    ];
  }

  function writeLayout(images,deletions = deletedImages) {
    rememberPlacements();
    const latest = readSaved(storageKey);
    const removed = new Set([...deletions,...(Array.isArray(latest?.deletedImages) ? latest.deletedImages : [])]);
    const materials = new Map([...savedImages(latest),...images]
      .filter(image => !removed.has(image.id)).map(image => [image.id,image]));
    // A save from another tab can update a style that this tab hasn't edited.
    const nextPlacements = Object.fromEntries(Object.entries(placementsByStyle).map(([style,placements]) => {
      const list = changedStyles.has(style) ? placements : savedStylePlacements(latest,style) ?? placements;
      return [style,list.filter(item => item && !removed.has(item.kind))];
    }));
    localStorage.setItem(storageKey,JSON.stringify({
      placements:nextPlacements[treeStyle], placementsByStyle:nextPlacements,
      custom:[...materials.values()], deletedImages:[...removed],
      muted, rotation:rotationTarget % (2 * Math.PI),
      giftsVisible,giftCount,treeStyle,
      gifts:gifts.map(({paper,color,wallpaper}) => ({paper,color,wallpaper:wallpaper?.source})),
    }));
    placementsByStyle = nextPlacements;
    embeddedImages = [...materials.values()];
    deletedImages = removed;
    changedStyles.clear();
  }

  function purgeDeletedLegacyImages(legacyLayout) {
    const images = legacyLayout?.custom;
    if (!Array.isArray(images) || !images.some(image => deletedImages.has(image?.id))) return;
    try {
      const cleaned = {...legacyLayout,custom:images.filter(image => !deletedImages.has(image?.id))};
      if (Array.isArray(cleaned.placements)) {
        cleaned.placements = cleaned.placements.filter(item => !deletedImages.has(item?.kind));
      }
      localStorage.setItem(legacyStorageKey,JSON.stringify(cleaned));
    } catch {
      // The saved deletion still prevents an old copy from appearing again.
    }
  }

  function isOccupied(index) {
    return ornaments.has(index) || missingImages.has(index);
  }

  function kindName(kind) {
    return definitions[kind]?.name ?? custom.get(kind)?.name ?? 'オーナメント';
  }

  function makeThumbnails() {
    const images = new Map();
    const miniScene = new THREE.Scene();
    miniScene.environment = scene.environment;
    for (const child of scene.children) {
      if (!child.isLight) continue;
      const light = child.clone();
      light.castShadow = false;
      miniScene.add(light);
    }
    const miniCamera = new THREE.OrthographicCamera(-.23,.23,.23,-.23,.1,4);
    miniCamera.position.set(.08,.11,1.5);
    miniCamera.lookAt(0,0,0);
    renderer.setPixelRatio(1);
    renderer.setSize(104,104,false);
    for (const kind of Object.keys(definitions)) {
      const model = makeOrnament(kind);
      model.rotation.y = kind === 'book' ? -.34 : -.18;
      miniScene.add(model);
      renderer.render(miniScene,miniCamera);
      images.set(kind,canvas.toDataURL('image/png'));
      miniScene.remove(model);
      model.getObjectByName('ball-shell')?.material.dispose();
    }
    renderer.setPixelRatio(displayRatio);
    return images;
  }

  function paintTiles() {
    const grid = el('ornament-grid');
    const template = el('tile-template');
    const items = [...Object.keys(definitions).map(id => ({id,name:definitions[id].name,url:thumbnails.get(id)})),...custom.values()];
    grid.replaceChildren(...items.map(item => {
      const button = template.content.firstElementChild.cloneNode(true);
      button.dataset.kind = item.id;
      button.title = item.name;
      const img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = item.url;
      button.querySelector('.tile-face').append(img);
      button.querySelector('.tile-label').textContent = item.name;
      button.addEventListener('click', () => {
        if (organizing) {
          const image = custom.get(item.id);
          if (image) confirmImageDeletion(image);
          return;
        }
        setStatus('');
        setPending(pending === item.id ? null : item.id);
      });
      return button;
    }));
  }

  function paintSound() {
    el('sound').setAttribute('aria-pressed', String(!muted));
    el('sound').setAttribute('aria-label',muted ? '音をオンにする' : '音をオフにする');
  }

  function setCatalogOpen(open,focusTarget = open ? catalogClose : catalogToggle) {
    if (open === !catalog.hidden) return;
    catalog.hidden = !open;
    catalogToggle.setAttribute('aria-expanded',String(open));
    if (!open && organizing) {
      organizing = false;
      paintState();
    }
    focusTarget.focus({preventScroll:true});
  }

  function openLinkedCatalog() {
    if (window.location.hash === '#controls') setCatalogOpen(true);
  }

  function paintTreeStyle() {
    if (!treeStyles.has(treeStyle)) {
      const style = makeStyle[treeStyle]();
      treeStyles.set(treeStyle,{...style,lean:-.46});
      tree.add(style.canopy);
    }
    const {canopy:activeCanopy,points} = treeStyles.get(treeStyle);
    visibleCanopy = activeCanopy;
    for (const style of treeStyles.values()) style.canopy.visible = style.canopy === activeCanopy;
    top.visible = topSupport.visible = treeStyle === 'fir' || treeStyle === 'yarn';
    stalk.visible = top.visible || treeStyle === 'paper';
    if (styleSelect) styleSelect.value = treeStyle;
    canvas.setAttribute('aria-label',treeStyleLabels[treeStyle]);
    for (const [index,anchor] of anchors.entries()) {
      anchor.point.copy(points[index]);
      anchor.marker.position.copy(anchor.point);
      anchor.socket.position.copy(anchor.point);
      const ornament = ornaments.get(index);
      if (ornament) mountOrnament(ornament,index);
    }
  }

  function mountOrnament(ornament,index) {
    const {point,angle} = anchors[index];
    const style = treeStyles.get(treeStyle);
    const {lean} = style;
    style.radii ??= measureCanopy(style.canopy);
    ornament.pivot.position.copy(point);
    ornament.pivot.rotation.set(lean,angle,0,'YXZ');
    ornament.setClearance(getOrnamentClearance(style.radii,point,angle,lean,ornament));
  }

  function paintState() {
    modeToggle.checked = editing;
    organizeButton.disabled = custom.size === 0;
    organizeButton.setAttribute('aria-pressed',String(organizing));
    for (const button of el('ornament-grid').children) {
      const kind = button.dataset.kind;
      const removable = organizing && custom.has(kind);
      button.hidden = organizing && !removable;
      button.toggleAttribute('data-removable',removable);
      button.setAttribute('aria-label',removable ? kindName(kind)+'を削除' : kindName(kind));
      if (removable) button.removeAttribute('aria-pressed');
      else button.setAttribute('aria-pressed',String(kind === pending));
    }
    const selected = ornaments.get(selection);
    el('panel-help').hidden = !organizing;
    el('pending-actions').hidden = !pending;
    el('placement-help').textContent = pending
      ? `${kindName(pending)}${moveFrom === null ? 'を飾る' : 'を移す'}枝を選んでね。`
      : '';
    const showSelection = Boolean(editing && selected && !pending);
    const gift = gifts[selectedGift];
    const showGift = editing && giftsVisible && Boolean(gift);
    el('show-gifts').hidden = !editing || giftsVisible || Boolean(pending);
    el('ornament-actions').hidden = !showSelection;
    editor.hidden = !showSelection && !showGift;
    el('ornament-size').hidden = !showSelection;
    el('gift-paper').hidden = !showGift;
    const showShape = showSelection && custom.has(selected.kind);
    el('ornament-shape').hidden = !showShape;
    if (showShape) {
      el('shape-cutout').setAttribute('aria-pressed',String(selected.shape === 'cutout'));
      el('shape-ball').setAttribute('aria-pressed',String(selected.shape === 'ball'));
    }
    const showColor = showSelection && Boolean(selected.ballShell);
    el('ornament-color').hidden = !showColor;
    if (showColor) paintBallColor(selected);
    if (showSelection) {
      el('editor-name').textContent = kindName(selected.kind);
      paintOrnamentSize(selected);
      dockEditor(selected.body);
    }
    if (showGift) {
      el('editor-name').textContent = 'プレゼント箱';
      giftCountInput.value = String(giftCount);
      for (const [index,option] of Array.from(giftTarget.options).entries()) {
        option.hidden = option.disabled = index >= giftCount;
      }
      giftTarget.value = String(selectedGift);
      giftPattern.value = gift.paper;
      giftColor.value = gift.color;
      giftPattern.disabled = giftColor.disabled = Boolean(gift.wallpaper);
      removeWallpaper.hidden = !gift.wallpaper;
      pickWallpaper.disabled = removeWallpaper.disabled = wallpaperLoading;
      dockEditor(gift.group);
    }
    canvas.dataset.mode = pending ? 'place' : 'explore';
    branchMarkers.visible = Boolean(pending);
    requestRender();
  }

  function dockEditor(object) {
    object.getWorldPosition(projection).project(camera);
    editor.dataset.side = projection.x > 0 ? 'left' : 'right';
    editor.dataset.edge = projection.y > 0 ? 'bottom' : 'top';
  }

  function clearSelection() {
    pending = moveFrom = selection = selectedGift = null;
    paintState();
  }

  function handleStageKeys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const {key} = event;
    if (key === '+' || key === '=' || key === '-' || key === '0') {
      event.preventDefault();
      const zoom = key === '-' ? view.zoom / zoomStep : view.zoom * zoomStep;
      changeView(key === '0' ? 1 : zoom);
    } else if (key === 'Enter') {
      event.preventDefault();
      ringVisible();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      const direction = key === 'ArrowRight' ? 1 : -1;
      if (editing && !pending && ornaments.size) selectOrnamentWithKeys(direction);
      else rotateBy(direction * Math.PI / 4);
    }
  }

  function selectOrnamentWithKeys(direction) {
    const placed = [...ornaments.keys()];
    const current = placed.indexOf(selection);
    const start = current < 0 && direction < 0 ? 0 : current;
    selection = placed[(start+direction+placed.length)%placed.length];
    selectedGift = null;
    const point = tree.localToWorld(anchors[selection].point.clone());
    if (point.z < 0) rotateBy(Math.atan2(-point.x,point.z));
    if (view.zoom > 1) changeView(1);
    paintState();
  }

  function paintGifts() {
    for (const [index,gift] of gifts.entries()) gift.group.visible = giftsVisible && index < giftCount;
  }

  function setGiftsVisible(visible) {
    giftsVisible = visible;
    paintGifts();
    if (visible) chooseGift(0);
    else clearSelection();
    canvas.focus({preventScroll:true});
    persist();
  }

  function chooseGift(index) {
    if (!giftsVisible || index >= giftCount || !gifts[index]) return;
    editing = true;
    pending = moveFrom = selection = null;
    selectedGift = index;
    paintState();
  }

  function changeGiftPaper() {
    const gift = gifts[selectedGift];
    if (!editing || !gift || gift.wallpaper || (gift.paper === giftPattern.value && gift.color === giftColor.value)) return;
    gift.setPaper(giftPattern.value,giftColor.value);
    requestRender();
    persist();
  }

  async function importGiftWallpaper(event) {
    const file = event.target.files[0];
    const gift = wallpaperTarget;
    event.target.value = '';
    wallpaperTarget = null;
    if (!file || !gift || wallpaperLoading) return;
    wallpaperLoading = true;
    paintState();
    try {
      const image = await resizeImage(file,320);
      setGiftWallpaper(gift,{source:image.toDataURL('image/webp',.85),image});
    } catch {
      setStatus('壁紙を開けませんでした。PNG・JPG・WebPの画像で試してね。');
    } finally {
      wallpaperLoading = false;
      paintState();
    }
  }

  function setGiftWallpaper(gift,wallpaper) {
    if (!gift) return;
    const previous = gift.wallpaper;
    gift.setWallpaper(wallpaper);
    try {
      writeLayout(embeddedImages);
      setStatus(wallpaper ? '箱の包装紙に壁紙を使いました。' : '');
    } catch {
      gift.setWallpaper(previous);
      setStatus('壁紙を保存できませんでした。ブラウザの空き容量を確認してね。');
    }
    paintState();
  }

  function paintOrnamentSize(item) {
    const percent = Math.round(item.scale * 100);
    sizeSlider.value = String(percent);
    sizeSlider.setAttribute('aria-valuetext',percent+'%');
    el('size-value').textContent = percent+'%';
  }

  function paintBallColor(item) {
    const color = item.ballColor ?? item.defaultBallColor;
    if (ballColorInput.value !== color) ballColorInput.value = color;
    resetBallColor.disabled = !item.ballColor;
  }

  function setPending(kind) {
    pending = kind;
    if (kind) editing = true;
    selectedGift = null;
    selection = kind ? null : moveFrom;
    moveFrom = null;
    paintState();
    if (kind) setCatalogOpen(false,canvas);
  }

  function setStatus(message) {
    clearTimeout(lastStatusTimer);
    el('status').textContent = message;
    if (message) lastStatusTimer = setTimeout(() => { el('status').textContent = ''; }, 6100);
  }

  function addOrnament(index, kind, scale = 1, shape, savedColor) {
    const image = custom.get(kind);
    const selectedShape = image && shape === 'ball' ? 'ball' : 'cutout';
    const model = makeHanging(kind,anchors[index],image,() => {
      const anchor = model.hit.userData.anchor;
      if (ornaments.get(anchor) !== model) return;
      mountOrnament(model,anchor);
      requestRender();
    },selectedShape);
    model.kind = kind;
    model.shape = selectedShape;
    model.ballShell = model.body.getObjectByName('ball-shell');
    if (model.ballShell) model.defaultBallColor = '#'+model.ballShell.material.color.getHexString();
    if (typeof savedColor === 'string' && /^#[0-9a-f]{6}$/i.test(savedColor)) {
      applyBallColor(model,savedColor.toLowerCase());
    }
    model.hit.userData.anchor = index;
    applyOrnamentScale(model,scale);
    tree.add(model.pivot);
    ornaments.set(index,model);
    return model;
  }

  function placeOnFrontBranch() {
    if (!pending) return;
    const openBranches = anchors.map((_,index) => index).filter(index => !isOccupied(index));
    if (!openBranches.length) {
      setStatus('枝がすべて埋まっています。飾りをひとつ外すと付けられます。');
      return;
    }

    tree.updateMatrixWorld();
    const candidates = openBranches.map(index => {
      const point = tree.localToWorld(anchors[index].point.clone());
      const score = Math.abs(point.x)*.18 + Math.abs(point.y - 1.38)*.25 - point.z;
      return {index,point,score};
    }).sort((a,b) => a.score - b.score);
    const findVisible = () => candidates.find(({point}) => {
      const screen = projection.copy(point).project(camera);
      return point.z > .05 && Math.abs(screen.x) < .91 && Math.abs(screen.y) < .89;
    });

    let branch = findVisible();
    if (!branch && view.zoom > 1) {
      changeView(1);
      branch = findVisible();
    }
    if (!branch) {
      const turnToBranch = ({point}) => Math.atan2(-point.x,point.z);
      branch = candidates.reduce((nearest,next) =>
        Math.abs(turnToBranch(next)) < Math.abs(turnToBranch(nearest)) ? next : nearest);
      rotationTarget = tree.rotation.y + turnToBranch(branch);
    }
    place(branch.index);
    canvas.focus({preventScroll:true});
  }

  function place(index) {
    if (!pending || isOccupied(index)) return;
    let item;
    if (moveFrom === null) {
      item = addOrnament(index,pending);
    } else {
      item = ornaments.get(moveFrom);
      ornaments.delete(moveFrom);
      mountOrnament(item,index);
      item.hit.userData.anchor = index;
      ornaments.set(index,item);
    }
    pending = null;
    moveFrom = null;
    selection = index;
    setStatus('');
    tapOrnament(item, .65);
    paintState();
    persist(true);
  }

  function applyOrnamentScale(item,scale) {
    item.scale = THREE.MathUtils.clamp(scale,minOrnamentScale,maxOrnamentScale);
    item.body.scale.setScalar(item.scale);
    mountOrnament(item,item.hit.userData.anchor);
  }

  function sizeSelected(scale) {
    const item = ornaments.get(selection);
    if (!item || pending || !Number.isFinite(scale)) return;
    applyOrnamentScale(item,scale);
    paintOrnamentSize(item);
    requestRender();
    persist(true);
  }

  function applyBallColor(item,color) {
    item.ballColor = color === item.defaultBallColor ? undefined : color;
    item.body.userData.ballColor = item.ballColor;
    item.ballShell?.material.color.set(item.ballColor ?? item.defaultBallColor);
  }

  function setSelectedBallColor(color) {
    const item = ornaments.get(selection);
    if (!item?.ballShell || pending || (color ?? item.defaultBallColor) === (item.ballColor ?? item.defaultBallColor)) return;
    applyBallColor(item,color);
    paintBallColor(item);
    requestRender();
    persist(true);
  }

  function setSelectedShape(shape) {
    const item = ornaments.get(selection);
    if (!item || pending || !custom.has(item.kind) || item.shape === shape) return;
    const replacement = addOrnament(selection,item.kind,item.scale,shape,item.ballColor);
    disposeHanging(item);
    tapOrnament(replacement,.55);
    paintState();
    persist(true);
  }

  function disposeHanging(item) {
    tree.remove(item.pivot);
    item.ballShell?.material.dispose();
    item.hit.geometry.dispose();
    item.hit.material.dispose();
    for (const child of item.swing.children.slice(0,2)) child.geometry.dispose();
  }

  function removeOrnament(anchor) {
    if (!detachOrnament(anchor)) return;
    paintState();
    persist(true);
  }

  function detachOrnament(anchor) {
    const item = ornaments.get(anchor);
    if (!item) return false;
    disposeHanging(item);
    ornaments.delete(anchor);
    if (selection === anchor) selection = null;
    if (moveFrom === anchor) {
      moveFrom = null;
      pending = null;
    }
    return true;
  }

  function confirmImageDeletion(image) {
    rememberPlacements();
    const latest = readSaved(storageKey);
    const count = Object.entries(placementsByStyle).reduce((total,[style,placements]) => {
      const list = changedStyles.has(style) ? placements : savedStylePlacements(latest,style) ?? placements;
      return total+list.filter(item => item?.kind === image.id).length;
    },0);
    const placementNote = count ? `各ツリーに飾った同じ素材も、合わせて${count}個外れます。` : '';
    el('delete-description').textContent = `「${image.name}」を素材一覧から削除します。${placementNote}`;
    el('delete-error').hidden = true;
    deleteDialog.dataset.image = image.id;
    deleteDialog.showModal();
  }

  function deleteImage(id) {
    const image = custom.get(id);
    if (!image) return false;
    const remaining = embeddedImages.filter(item => item.id !== id);
    const deletions = new Set(deletedImages).add(id);
    try {
      writeLayout(remaining,deletions);
    } catch {
      el('delete-error').hidden = false;
      return false;
    }
    custom.delete(id);
    if (!custom.size) organizing = false;
    if (pending === id) setPending(null);
    for (const [anchor,item] of ornaments) {
      if (item.kind === id) detachOrnament(anchor);
    }
    paintTiles();
    paintState();
    if (image.url.startsWith('blob:')) URL.revokeObjectURL(image.url);
    // If storage is temporarily unavailable, the next load retries the cleanup.
    imageStorage?.remove(id).catch(() => {});
    purgeDeletedLegacyImages(readSaved(legacyStorageKey));
    return true;
  }

  async function resizeImage(file,maxDimension) {
    const image = await createImageBitmap(file);
    try {
      const ratio = Math.min(1,maxDimension/Math.max(image.width,image.height));
      const resized = document.createElement('canvas');
      resized.width = Math.max(1,Math.round(image.width*ratio));
      resized.height = Math.max(1,Math.round(image.height*ratio));
      resized.getContext('2d').drawImage(image,0,0,resized.width,resized.height);
      return resized;
    } finally {
      image.close();
    }
  }

  async function importImage(file) {
    if (!['image/png','image/webp'].includes(file.type) && !/\.(png|webp)$/i.test(file.name)) {
      setStatus('PNGまたはWebPの画像を選んでね。');
      return;
    }
    let resized;
    try {
      resized = await resizeImage(file,420);
    } catch {
      setStatus('この画像を開けませんでした。別の画像で試してね。');
      return;
    }

    const id = 'custom-' + crypto.randomUUID();
    const name = file.name.replace(/\.[^.]+$/,'').trim() || 'マイオーナメント';
    const image = {id,name,width:resized.width,height:resized.height};
    try {
      if (imageStorage) {
        const blob = await new Promise(resolve => resized.toBlob(resolve,'image/webp',.9));
        if (!blob) throw new Error('Unable to encode ornament image');
        await imageStorage.save({...image,blob,addedAt:Date.now()});
        image.url = URL.createObjectURL(blob);
      } else {
        image.url = resized.toDataURL('image/webp',.9);
        const images = [...embeddedImages,image];
        writeLayout(images);
      }
    } catch (error) {
      setStatus(error?.name === 'QuotaExceededError'
        ? 'ブラウザの保存容量がいっぱいで、素材を追加できませんでした。'
        : '素材を保存できませんでした。もう一度試してね。');
      return;
    }

    custom.set(id,image);
    organizing = false;
    paintTiles();
    setPending(id);
    setStatus('素材を追加しました。');
  }

  function resize() {
    const width = Math.max(1,stage.clientWidth);
    const height = Math.max(1,stage.clientHeight);
    renderer.setSize(width,height,false);
    setFraming(width/height,view);
    if (!editor.hidden) dockEditor(gifts[selectedGift]?.group ?? ornaments.get(selection).body);
    requestRender();
  }

  function setFraming(ratio,{zoom=1,x=0,y=0} = {}) {
    const viewHeight = Math.max(4.24,3.42 / ratio);
    const viewWidth = viewHeight * ratio;
    camera.left = viewWidth * (x - .5/zoom);
    camera.right = viewWidth * (x + .5/zoom);
    camera.top = viewHeight * (y + .5/zoom);
    camera.bottom = viewHeight * (y - .5/zoom);
    camera.updateProjectionMatrix();
  }

  function viewPoint(clientX,clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x:(clientX-rect.left)/rect.width-.5,
      y:.5-(clientY-rect.top)/rect.height,
    };
  }

  function changeView(target,from = {x:0,y:0},to = from) {
    let zoom = THREE.MathUtils.clamp(target,1,maxZoom);
    if (zoom < 1.001) zoom = 1;
    const bound = (1 - 1/zoom) / 2;
    view.x = THREE.MathUtils.clamp(view.x + from.x/view.zoom - to.x/zoom,-bound,bound);
    view.y = THREE.MathUtils.clamp(view.y + from.y/view.zoom - to.y/zoom,-bound,bound);
    view.zoom = zoom;
    canvas.dataset.zoomed = String(zoom > 1);
    setFraming(stage.clientWidth/stage.clientHeight,view);
    requestRender();
  }

  function onWheel(event) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    const delta = THREE.MathUtils.clamp(event.deltaY * unit,-180,180);
    changeView(view.zoom * Math.exp(-delta * .0028),viewPoint(event.clientX,event.clientY));
  }

  function requestRender() {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(render);
  }

  function render(time) {
    frame = 0;
    if (exportInProgress) return;
    const dt = lastTime ? Math.min(.033,(time - lastTime) / 1000) : .016;
    lastTime = time;
    const difference = rotationTarget - tree.rotation.y;
    tree.rotation.y += difference * (reducedMotion ? 1 : 1 - Math.exp(-dt * (pointer?.mode === 'rotate' ? 27 : 13)));
    if (Math.abs(difference) < .002) tree.rotation.y = rotationTarget;
    let moving = tree.rotation.y !== rotationTarget;
    for (const item of ornaments.values()) {
      if (Math.abs(item.velocity) + Math.abs(item.angle) + Math.abs(item.twistVelocity) + Math.abs(item.twist) < .007) {
        item.angle = item.velocity = item.twist = item.twistVelocity = 0;
      } else {
        const soft = definitions[item.kind]?.quiet === true;
        const spring = soft ? 22 : 34;
        item.velocity += (-spring * item.angle - (soft ? 4.1 : 3.15) * item.velocity) * dt;
        item.angle += item.velocity * dt;
        item.twistVelocity += (-spring * .55 * item.twist - 3.8 * item.twistVelocity) * dt;
        item.twist += item.twistVelocity * dt;
        moving = true;
      }
      item.swing.rotation.z = item.angle;
      item.swing.rotation.x = item.angle * .31;
      item.body.rotation.y = item.twist;
      item.updateThread?.();
    }
    if (pending) updateMarkers();
    if (dirty || moving) renderer.render(scene,camera);
    dirty = moving;
    if (moving) frame = requestAnimationFrame(render);
    else lastTime = 0;
  }

  function updateMarkers() {
    const sine = Math.sin(tree.rotation.y);
    const cosine = Math.cos(tree.rotation.y);
    for (const [index, anchor] of anchors.entries()) {
      const z = -anchor.point.x * sine + anchor.point.z * cosine;
      const front = z > -.015 && !isOccupied(index);
      anchor.marker.visible = front;
      anchor.socket.visible = front;
    }
  }

  function rotateBy(angle) {
    rotationTarget += angle;
    requestRender();
    persist();
  }

  function normalizePointer(event) {
    const rect = canvas.getBoundingClientRect();
    coordinates.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    tree.updateMatrixWorld(true);
    ray.setFromCamera(coordinates,camera);
  }

  function pinchPosition() {
    const [a,b] = Array.from(activePointers.values());
    return {
      distance:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y)),
      center:viewPoint((a.x+b.x)/2,(a.y+b.y)/2),
    };
  }

  function onPointerDown(event) {
    if (activePointers.size >= 2 || event.button !== 0 || (activePointers.size && event.pointerType !== 'touch')) return;
    if (!catalog.hidden) {
      setCatalogOpen(false,canvas);
      return;
    }
    const point = {x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId,point);
    if (activePointers.size === 2) {
      if (pointer?.mode === 'rotate') persist();
      pointer = null;
      pinch = pinchPosition();
      return;
    }
    pointer = {
      id:event.pointerId, start:point, last:point,
      lastTime:event.timeStamp,velocity:0,mode:null,
    };
  }

  function onPointerMove(event) {
    if (!activePointers.has(event.pointerId)) return;
    const point = {x:event.clientX,y:event.clientY};
    activePointers.set(event.pointerId,point);
    if (pinch) {
      const next = pinchPosition();
      changeView(view.zoom * next.distance / pinch.distance,pinch.center,next.center);
      pinch = next;
      return;
    }
    if (event.pointerId !== pointer?.id) return;
    const dx = point.x - pointer.last.x;
    if (!pointer.mode) {
      const travelX = point.x - pointer.start.x;
      const travelY = point.y - pointer.start.y;
      if (Math.hypot(travelX,travelY) < 7) return;
      pointer.mode = view.zoom > 1 && Math.abs(travelY) > Math.abs(travelX) ? 'pan' : 'rotate';
    }
    if (pointer.mode === 'pan') {
      changeView(view.zoom,viewPoint(pointer.last.x,pointer.last.y),viewPoint(point.x,point.y));
    } else {
      rotationTarget += dx * .011;
      const elapsed = Math.max(8,event.timeStamp - pointer.lastTime);
      pointer.velocity = .53 * pointer.velocity + .47 * (dx / elapsed);
      requestRender();
    }
    pointer.last = point;
    pointer.lastTime = event.timeStamp;
  }

  function onPointerUp(event) {
    if (!activePointers.delete(event.pointerId)) return;
    if (pinch) {
      pinch = null;
      return;
    }
    if (event.pointerId !== pointer?.id) return;
    const gesture = pointer;
    pointer = null;
    if (gesture.mode === 'rotate') {
      if (!reducedMotion && event.timeStamp - gesture.lastTime < 92) {
        rotationTarget += THREE.MathUtils.clamp(gesture.velocity * .32,-.42,.42);
      }
      requestRender();
      persist();
    } else if (!gesture.mode) {
      normalizePointer(event);
      if (pending) handlePlacementTap();
      else handleOrnamentTap();
    }
  }

  function cancelPointer(event) {
    if (!activePointers.delete(event.pointerId)) return;
    pinch = null;
    if (event.pointerId !== pointer?.id) return;
    if (pointer.mode === 'rotate') persist();
    pointer = null;
  }

  function handlePlacementTap() {
    const hits = ray.intersectObjects(anchors.filter(item => item.socket.visible).map(item => item.socket));
    if (hits.length) place(hits[0].object.userData.anchor);
  }

  function handleOrnamentTap() {
    const hit = ray.intersectObjects(Array.from(ornaments.values(),item => item.hit))[0];
    const giftHit = editing && giftsVisible && ray.intersectObjects(giftSurfaces.slice(0,giftCount))[0];
    if (giftHit && (!hit || giftHit.distance < hit.distance)) {
      chooseGift(giftHit.object.userData.giftIndex);
      return;
    }
    const branch = hit && treeStyle !== 'glass' && ray.intersectObjects([stalk,visibleCanopy],true)[0];
    if (!hit || (branch && branch.distance < hit.distance-.035)) {
      if (editing) clearSelection();
      return;
    }
    const anchor = hit.object.userData.anchor;
    const item = ornaments.get(anchor);
    const local = item.swing.worldToLocal(hit.point.clone());
    tapOrnament(item,local.x > 0 ? 1 : -1);
    if (editing) {
      selection = anchor;
      selectedGift = null;
      paintState();
    }
  }

  function tapOrnament(item,direction = 1) {
    const amplitude = reducedMotion ? .33 : 1;
    const soft = definitions[item.kind]?.quiet;
    item.velocity = THREE.MathUtils.clamp(item.velocity + direction * (soft ? 2.6 : 3.5) * amplitude,-5.7,5.7);
    item.twistVelocity = -direction * 2.5 * amplitude;
    playChime(item.kind);
    shine(item);
    requestRender();
  }

  function shine(item) {
    const position = item.body.getWorldPosition(new THREE.Vector3()).project(camera);
    const glint = document.createElement('span');
    glint.textContent = '✧';
    glint.style.left = String((position.x + 1) * 50) + '%';
    glint.style.top = String((1 - position.y) * 50) + '%';
    el('glints').append(glint);
    glint.addEventListener('animationend', () => glint.remove(), {once:true});
  }

  function ringVisible() {
    for (const timer of audienceTimers) clearTimeout(timer);
    audienceTimers = [];
    const front = Array.from(ornaments).filter(([index,item]) => {
      if (tree.localToWorld(projection.copy(anchors[index].point)).z < -.035) return false;
      item.body.getWorldPosition(projection).project(camera);
      return Math.abs(projection.x) < 1 && Math.abs(projection.y) < 1;
    });
    const group = (front.length ? front : Array.from(ornaments)).slice(0,9).map(([,item]) => item);
    if (!group.length) return;
    if (!muted) getAudio();
    group.forEach((item,index) => {
      if (index === 0) tapOrnament(item,.7);
      else audienceTimers.push(setTimeout(() => tapOrnament(item,(index % 2 ? -1 : 1) * .7),index * 78));
    });
  }

  function getAudio() {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return null;
    try {
      audio ??= new AudioEngine();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      return audio;
    } catch { return null; }
  }

  function playChime(kind, level = 1) {
    if (muted) return;
    const context = getAudio();
    if (!context) return;
    const note = definitions[kind]?.note ?? 1080;
    const quiet = definitions[kind]?.quiet === true;
    const now = context.currentTime;
    const initial = (quiet ? .022 : .052) * level;
    for (const [ratio, volume, decay] of [[1,1,.62],[1.502,.29,.34],[2.012,.18,.27]]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = note * ratio;
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(initial * volume,now + .009);
      gain.gain.exponentialRampToValueAtTime(.0001,now + decay * (quiet ? .62 : 1));
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + decay + .02);
    }
  }

  function exportPng() {
    if (exportInProgress) return;
    exportInProgress = true;
    const oldMarkers = branchMarkers.visible;
    el('export').disabled = true;
    try {
      branchMarkers.visible = false;
      shadow.visible = false;
      renderer.setPixelRatio(1);
      renderer.setSize(1400,1600,false);
      setFraming(1400/1600);
      renderer.render(scene,camera);
      canvas.toBlob(blob => {
        el('export').disabled = false;
        if (!blob) {
          setStatus('PNGの書き出しに失敗しました。');
          return;
        }
        const download = document.createElement('a');
        download.href = URL.createObjectURL(blob);
        download.download = 'glass-noel-tree.png';
        download.click();
        setTimeout(() => URL.revokeObjectURL(download.href),30000);
        setStatus('透過PNGを書き出しました。');
      },'image/png');
    } catch {
      el('export').disabled = false;
      setStatus('PNGの書き出しに失敗しました。');
    } finally {
      renderer.setPixelRatio(displayRatio);
      branchMarkers.visible = oldMarkers;
      shadow.visible = true;
      exportInProgress = false;
      resize();
    }
  }
}
