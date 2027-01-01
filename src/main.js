import * as THREE from 'three';
import { createDeterministicPhysicsEngine, FIXED_TIMESTEP } from '../shared/physics/physics-engine.js';
import { predictDualArrowShot } from '../shared/physics/trajectory-predictor.js';

const $ = (selector) => document.querySelector(selector);
const menu = $('#menu');
const gameWrap = $('#gameWrap');
const gameElement = $('#game');
const statusElement = $('#status');
const powerElement = $('#power');
const turnElement = $('#turn');
const scoreElement = $('#score');

let renderer;
let scene;
let camera;
let physics;
let cue;
let aimDirection = new THREE.Vector2(0, -1);
let ballMeshes = new Map();
let raycaster;
let dragStart = null;
let isAiming = false;
let score = 0;
let playerTurn = true;
let animationFrame = 0;
let gameMode = 'ai';
let spinX = 0;
let spinY = 0;
let aiTimer = 0;
let aiTurnActive = false;
let cuePullback = 0;
let trajectoryCueLine;
let trajectoryObjectLine;
let trajectoryGhost;

function setStatus(message) {
  statusElement.textContent = message;
}

async function startGame(mode = 'ai') {
  gameMode = mode;
  score = 0;
  playerTurn = true;
  ballMeshes = new Map();
  cuePullback = 0;
  spinX = 0;
  spinY = 0;
  menu.hidden = true;
  gameWrap.hidden = false;
  setStatus(mode === 'practice' ? 'โหมดฝึกซ้อมพร้อมใช้งาน' : 'รอให้ลูกหยุด');

  physics = await createDeterministicPhysicsEngine();
  await createSnookerBalls();
  setupScene();
  setupInput();
  animate();
}

function setupScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071511);
  scene.fog = new THREE.Fog(0x071511, 8, 14);

  camera = new THREE.PerspectiveCamera(42, gameElement.clientWidth / gameElement.clientHeight, 0.01, 30);
  camera.position.set(0, 3.2, 3.7);
  camera.lookAt(0, 0.806, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(gameElement.clientWidth, gameElement.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const arPanel = $('#arPanel');
  gameElement.replaceChildren(renderer.domElement);
  if (arPanel) gameElement.append(arPanel);

  scene.add(new THREE.HemisphereLight(0xe6fff3, 0x1d1810, 1.8));
  const keyLight = new THREE.DirectionalLight(0xfff1c8, 2.4);
  keyLight.position.set(2.5, 5, 2);
  keyLight.castShadow = true;
  scene.add(keyLight);

  createRoom();
  createTable();
  createCue();
  createTrajectory();
  createBallVisuals();
  raycaster = new THREE.Raycaster();
}

function createRoom() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.MeshStandardMaterial({ color: 0x2b241b, roughness: 0.82 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 5),
    new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 0.9 })
  );
  backWall.position.set(0, 2.5, -5);
  backWall.receiveShadow = true;
  scene.add(backWall);
}

function createTable() {
  const halfWidth = 1.778 / 2;
  const halfLength = 3.569 / 2;
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(1.778, 0.05, 3.569),
    new THREE.MeshStandardMaterial({ color: 0x176a43, roughness: 0.72 })
  );
  bed.position.y = 0.806;
  bed.receiveShadow = true;
  scene.add(bed);

  const wood = new THREE.MeshStandardMaterial({ color: 0x5a321b, roughness: 0.48 });
  const railGeometry = new THREE.BoxGeometry(1.778 - 0.12, 0.12, 0.10);
  for (const z of [-halfLength, halfLength]) {
    const rail = new THREE.Mesh(railGeometry, wood);
    rail.position.set(0, 0.86, z);
    rail.castShadow = true;
    scene.add(rail);
  }
  const sideRailGeometry = new THREE.BoxGeometry(0.10, 0.12, 3.569 - 0.12);
  for (const x of [-halfWidth, halfWidth]) {
    const rail = new THREE.Mesh(sideRailGeometry, wood);
    rail.position.set(x, 0.86, 0);
    rail.castShadow = true;
    scene.add(rail);
  }

  const pocketMaterial = new THREE.MeshStandardMaterial({ color: 0x020302, roughness: 0.75 });
  const pocketPositions = [
    [-halfWidth, -halfLength], [0, -halfLength], [halfWidth, -halfLength],
    [-halfWidth, halfLength], [0, halfLength], [halfWidth, halfLength]
  ];
  for (const [x, z] of pocketPositions) {
    const pocket = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.012, 20), pocketMaterial);
    pocket.position.set(x, 0.84, z);
    scene.add(pocket);
  }

  for (const x of [-0.94, 0.94]) {
    for (const z of [-1.66, 1.66]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.76, 12), wood);
      leg.position.set(x, 0.38, z);
      leg.castShadow = true;
      scene.add(leg);
    }
  }
}

async function createSnookerBalls() {
  await physics.addBall('white', { x: 0, y: 0.806, z: 0.9 });
  const rackRows = [
    { z: -1.05, count: 1, startX: 0 },
    { z: -1.10, count: 2, startX: -0.02625 },
    { z: -1.15, count: 3, startX: -0.0525 },
    { z: -1.20, count: 4, startX: -0.07875 },
    { z: -1.25, count: 5, startX: -0.105 }
  ];
  let redIndex = 0;
  for (const row of rackRows) {
    for (let index = 0; index < row.count; index += 1) {
      const x = row.startX + index * 0.0525;
      await physics.addBall(`red-${++redIndex}`, { x, y: 0.806, z: row.z });
    }
  }
  const colours = [
    ['yellow', -0.4], ['green', -0.1], ['brown', 0.2],
    ['blue', 0.5], ['pink', 0.78], ['black', 1.05]
  ];
  for (const [id, z] of colours) {
    await physics.addBall(id, { x: 0, y: 0.806, z: -z });
  }
}

function createCue() {
  cue = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.018, 1.55, 16),
    new THREE.MeshStandardMaterial({ color: 0xd4b26b, roughness: 0.38 })
  );
  shaft.rotation.x = Math.PI / 2;
  cue.add(shaft);
  const tip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: 0x63aeb1, roughness: 0.55 })
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.787;
  cue.add(tip);
  scene.add(cue);
}

function createTrajectory() {
  trajectoryCueLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({ color: 0x25afff, dashSize: 0.07, gapSize: 0.045, transparent: true, opacity: 0.9 })
  );
  trajectoryCueLine.computeLineDistances();
  scene.add(trajectoryCueLine);

  trajectoryObjectLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({ color: 0xd9b45b, dashSize: 0.07, gapSize: 0.035, transparent: true, opacity: 0.95 })
  );
  trajectoryObjectLine.computeLineDistances();
  scene.add(trajectoryObjectLine);

  trajectoryGhost = new THREE.Mesh(
    new THREE.RingGeometry(0.025, 0.029, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  trajectoryGhost.rotation.x = -Math.PI / 2;
  scene.add(trajectoryGhost);
}

const ballColors = {
  white: 0xf8f5df,
  yellow: 0xf1c40f,
  green: 0x138b52,
  brown: 0x70422a,
  blue: 0x1c54a5,
  pink: 0xf29ab7,
  black: 0x111111
};

function createBallVisuals() {
  const snapshot = physics.snapshot();
  for (const [id, state] of Object.entries(snapshot)) {
    const color = id === 'white' ? ballColors.white
      : id.startsWith('red') ? 0xc52b32
      : ballColors[id] || 0xffffff;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.02625, 18, 12),
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.2 })
    );
    mesh.position.set(state.x, state.y, state.z);
    mesh.castShadow = true;
    scene.add(mesh);
    ballMeshes.set(id, mesh);
  }
}

function setupInput() {
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (event) => {
    if (!playerTurn) return;
    isAiming = true;
    dragStart = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!isAiming || !dragStart) return;
    const dx = event.clientX - dragStart.x;
    const dy = event.clientY - dragStart.y;
    const length = Math.hypot(dx, dy);
    if (length > 4) {
      aimDirection.set(-dx / length, -dy / length).normalize();
    }
  });
  canvas.addEventListener('pointerup', () => {
    if (isAiming) shoot();
    isAiming = false;
    dragStart = null;
  });
  window.addEventListener('resize', resize);
}

function shoot() {
  if (!playerTurn) return;
  const speed = 1.2 + (Number(powerElement.value) / 100) * 4.8;
  physics.applyShot('white', {
    direction: { x: aimDirection.x, z: aimDirection.y },
    speed,
    spinX,
    spinY
  });
  cuePullback = 0.15 + Number(powerElement.value) / 500;
  playerTurn = false;
  aiTurnActive = false;
  turnElement.textContent = 'รอให้ลูกหยุด';
  setStatus('กำลังคำนวณการชน');
}

function updateCue() {
  const white = physics.getBall('white');
  if (!white) return;
  cue.position.set(white.x, white.y + 0.02, white.z);
  cue.rotation.y = Math.atan2(aimDirection.x, aimDirection.y);
  cue.position.x -= aimDirection.x * (0.52 + cuePullback);
  cue.position.z -= aimDirection.y * (0.52 + cuePullback);
  if (!playerTurn) cuePullback = Math.max(0, cuePullback - 0.018);
}

function updateTrajectory() {
  if (!physics || !trajectoryCueLine) return;
  const white = physics.getBall('white');
  if (!white) return;
  const balls = [...physics.snapshot ? Object.entries(physics.snapshot()).map(([id, state]) => ({ id, ...state })) : []];
  const prediction = predictDualArrowShot({
    cuePos: { x: white.x, z: white.z },
    dir: { x: aimDirection.x, z: aimDirection.y },
    balls,
    ballRadius: 0.02625,
    halfWidth: 1.778 / 2,
    halfLength: 3.569 / 2,
    spinX,
    spinY,
    power01: Number(powerElement.value) / 100
  });

  const cueEnd = prediction.hitType === 'ball'
    ? prediction.ghostCenter
    : prediction.ghostCenter;
  trajectoryCueLine.geometry.dispose();
  trajectoryCueLine.geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(white.x, 0.86, white.z),
    new THREE.Vector3(cueEnd.x, 0.86, cueEnd.z)
  ]);
  trajectoryCueLine.computeLineDistances();

  if (prediction.hitType === 'ball' && prediction.objectArrowDir) {
    const length = 0.42;
    const objectEnd = {
      x: prediction.ghostCenter.x + prediction.objectArrowDir.x * length,
      z: prediction.ghostCenter.z + prediction.objectArrowDir.z * length
    };
    trajectoryObjectLine.visible = true;
    trajectoryObjectLine.geometry.dispose();
    trajectoryObjectLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(prediction.ghostCenter.x, 0.865, prediction.ghostCenter.z),
      new THREE.Vector3(objectEnd.x, 0.865, objectEnd.z)
    ]);
    trajectoryObjectLine.computeLineDistances();
    trajectoryGhost.visible = true;
    trajectoryGhost.position.set(prediction.ghostCenter.x, 0.867, prediction.ghostCenter.z);
  } else {
    trajectoryObjectLine.visible = false;
    trajectoryGhost.visible = prediction.hitType === 'cushion';
    if (prediction.hitType === 'cushion') {
      trajectoryGhost.position.set(prediction.ghostCenter.x, 0.867, prediction.ghostCenter.z);
    }
  }
}

function animate() {
  animationFrame = requestAnimationFrame(animate);
  physics.step(FIXED_TIMESTEP);

  const snapshot = physics.snapshot();
  for (const [id, state] of Object.entries(snapshot)) {
    const mesh = ballMeshes.get(id);
    if (!mesh) continue;
    mesh.position.set(state.x, state.y, state.z);
    mesh.visible = state.active;
  }

  updateCue();
  if (playerTurn) updateTrajectory();
  if (!playerTurn && physics.areAllBallsSleeping()) finishTurn();
  renderer.render(scene, camera);
}

function finishTurn() {
  if (!playerTurn) {
    updateScoreFromBalls();
  }
  playerTurn = true;
  if (gameMode === 'ai' && !aiTurnActive) {
    turnElement.textContent = 'AI กำลังวิเคราะห์การตี';
    setStatus('AI กำลังวิเคราะห์มุมลูกเป้าหมาย');
    window.clearTimeout(aiTimer);
    aiTimer = window.setTimeout(playAiTurn, 900);
  } else if (aiTurnActive) {
    aiTurnActive = false;
    turnElement.textContent = 'ตาของคุณ';
    setStatus('AI ได้ตีจบแล้ว คุณสามารถเล็งได้');
  } else {
    turnElement.textContent = 'ตาของคุณ';
    setStatus('คุณสามารถเล็งและยิงได้');
  }
}

function updateScoreFromBalls() {
  const snapshot = physics.snapshot();
  let pocketedPoints = 0;
  for (const [id, state] of Object.entries(snapshot)) {
    if (id === 'white' || state.active) continue;
    if (id.startsWith('red')) pocketedPoints += 1;
    else pocketedPoints += { yellow: 2, green: 3, brown: 4, blue: 5, pink: 6, black: 7 }[id] || 0;
  }
  if (pocketedPoints > score) {
    score = pocketedPoints;
  }
  scoreElement.textContent = `คะแนนของคุณ: ${score}`;
}

function playAiTurn() {
  if (!playerTurn) return;
  const snapshot = physics.snapshot();
  const white = snapshot.white;
  const targets = Object.entries(snapshot)
    .filter(([id, state]) => id !== 'white' && state.active)
    .sort((a, b) => {
      const distanceA = Math.hypot(a[1].x - white.x, a[1].z - white.z);
      const distanceB = Math.hypot(b[1].x - white.x, b[1].z - white.z);
      return distanceA - distanceB;
    });
  if (targets.length === 0) {
    turnElement.textContent = 'ตาของคุณ';
    setStatus('การแข่งขันจบแล้ว');
    playerTurn = true;
    return;
  }

  const [, target] = targets[0];
  aimDirection.set(target.x - white.x, target.z - white.z).normalize();
  turnElement.textContent = 'AI กำลังเล็ง';
  setStatus('AI กำลังเตรียมไม้คิว');
  window.setTimeout(() => {
    const speed = 3.2;
    aiTurnActive = true;
    physics.applyShot('white', {
      direction: { x: aimDirection.x, z: aimDirection.y },
      speed,
      spinX: 0,
      spinY: 0
    });
    playerTurn = false;
    turnElement.textContent = 'AI กำลังตี';
  }, 700);
}

function resize() {
  if (!renderer) return;
  camera.aspect = gameElement.clientWidth / gameElement.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(gameElement.clientWidth, gameElement.clientHeight);
}

$('#play3d').addEventListener('click', () => startGame('ai'));
$('#practice').addEventListener('click', () => startGame('practice'));
$('#ar').addEventListener('click', () => {
  startGame('practice').then(() => {
    const arPanel = $('#arPanel');
    arPanel.style.display = 'grid';
    $('#arTitle').textContent = 'อุปกรณ์นี้ไม่รองรับการล็อก AR';
    $('#arMessage').textContent = 'เบราว์เซอร์หรืออุปกรณ์ยังไม่รองรับ World Tracking แบบปลอดภัย คุณสามารถเล่นโหมด 3D ปกติได้ทันที';
  });
});
$('#back').addEventListener('click', () => {
  cancelAnimationFrame(animationFrame);
  gameWrap.hidden = true;
  menu.hidden = false;
  if (renderer) {
    renderer.dispose();
    gameElement.replaceChildren();
  }
});

powerElement.addEventListener('input', () => {
  $('#powerValue').textContent = `${powerElement.value}%`;
  updateTrajectory();
});

const spinPad = $('#spinPad');
function updateSpin(event) {
  if (!playerTurn) return;
  const rect = spinPad.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  const nx = (x / rect.width - 0.5) * 2;
  const ny = (y / rect.height - 0.5) * 2;
  spinX = Math.max(-0.72, Math.min(0.72, nx * 0.72));
  spinY = Math.max(-0.72, Math.min(0.72, -ny * 0.72));
  const magnitude = Math.hypot(spinX, spinY);
  if (magnitude > 0.72) {
    const scale = 0.72 / magnitude;
    spinX *= scale;
    spinY *= scale;
  }
  const dotRadius = rect.width * 0.06;
  const dotLeft = ((spinX / 0.72 + 1) * 0.5) * rect.width - dotRadius;
  const dotTop = ((-spinY / 0.72 + 1) * 0.5) * rect.height - dotRadius;
  $('#spinDot').style.left = `${dotLeft}px`;
  $('#spinDot').style.top = `${dotTop}px`;
  const labels = [];
  if (spinY > 0.12) labels.push('ลูกตาม');
  if (spinY < -0.12) labels.push('ลูกถอย');
  if (spinX < -0.12) labels.push('ลูกหมุนซ้าย');
  if (spinX > 0.12) labels.push('ลูกหมุนขวา');
  $('#spinLabel').textContent = `จุดสัมผัสลูกขาว: ${labels.join(' + ') || 'กลาง'}`;
  updateTrajectory();
}
spinPad.addEventListener('pointerdown', (event) => {
  spinPad.setPointerCapture(event.pointerId);
  updateSpin(event);
});
spinPad.addEventListener('pointermove', (event) => {
  if (spinPad.hasPointerCapture(event.pointerId)) updateSpin(event);
});
spinPad.addEventListener('pointerup', (event) => {
  if (spinPad.hasPointerCapture(event.pointerId)) spinPad.releasePointerCapture(event.pointerId);
});

function setCameraView(position, target = new THREE.Vector3(0, 0.806, 0)) {
  if (!camera) return;
  camera.position.copy(position);
  camera.lookAt(target);
}
$('#viewTable').addEventListener('click', () => setCameraView(new THREE.Vector3(0, 3.2, 3.7)));
$('#viewCue').addEventListener('click', () => {
  const white = physics?.getBall('white');
  if (white) setCameraView(new THREE.Vector3(white.x, 1.25, white.z + 1.15));
});
$('#viewTop').addEventListener('click', () => setCameraView(new THREE.Vector3(0, 5.8, 0)));
$('#resetCamera').addEventListener('click', () => setCameraView(new THREE.Vector3(0, 3.2, 3.7)));
$('#undoShot').addEventListener('click', () => startGame(gameMode));

$('#customize').addEventListener('click', () => setMenuNotice('ปรับแต่งโต๊ะพร้อมใช้: ผ้าเขียวคลาสสิก'));
$('#settings').addEventListener('click', () => setMenuNotice('ตั้งค่า: กำลังเล่นแบบมือถือและแนวนอน'));
$('#howto').addEventListener('click', () => setMenuNotice('วิธีเล่น: ลากบนกระดานเพื่อเล็ง กดลูกขาวเพื่อเลือกจุดหมุน และเลื่อนแรงตี'));
$('#arPlace').addEventListener('click', () => {
  $('#arPanel').style.display = 'none';
  setStatus('วางโต๊ะเรียบร้อยแล้ว (โหมด 3D แบบสำรอง)');
});
$('#arClose').addEventListener('click', () => {
  $('#arPanel').style.display = 'none';
  setStatus('กำลังใช้โหมด 3D ปกติ');
});

function setMenuNotice(message) {
  let notice = $('#menuNotice');
  if (!notice) {
    notice = document.createElement('p');
    notice.id = 'menuNotice';
    notice.style.textAlign = 'center';
    notice.style.color = '#84d6b2';
    menu.append(notice);
  }
  notice.textContent = message;
}
