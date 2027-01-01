import * as THREE from 'three';
import { createDeterministicPhysicsEngine, FIXED_TIMESTEP } from '../shared/physics/physics-engine.js';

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

function setStatus(message) {
  statusElement.textContent = message;
}

async function startGame(mode = 'ai') {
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
  gameElement.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xe6fff3, 0x1d1810, 1.8));
  const keyLight = new THREE.DirectionalLight(0xfff1c8, 2.4);
  keyLight.position.set(2.5, 5, 2);
  keyLight.castShadow = true;
  scene.add(keyLight);

  createRoom();
  createTable();
  createCue();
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
  physics.applyShot('white', { direction: { x: aimDirection.x, z: aimDirection.y }, speed });
  playerTurn = false;
  turnElement.textContent = 'รอให้ลูกหยุด';
  setStatus('กำลังคำนวณการชน');
}

function updateCue() {
  const white = physics.getBall('white');
  if (!white) return;
  cue.position.set(white.x, white.y + 0.02, white.z);
  cue.rotation.y = Math.atan2(aimDirection.x, aimDirection.y);
  cue.position.x -= aimDirection.x * 0.52;
  cue.position.z -= aimDirection.y * 0.52;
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
  if (!playerTurn && physics.areAllBallsSleeping()) finishTurn();
  renderer.render(scene, camera);
}

function finishTurn() {
  playerTurn = true;
  turnElement.textContent = 'ตาของคุณ';
  setStatus('คุณสามารถเล็งและยิงได้');
  const pocketed = [...ballMeshes.values()].filter((mesh) => !mesh.visible).length;
  if (pocketed > score) {
    score = pocketed;
    scoreElement.textContent = `คะแนน: ${score}`;
  }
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
  setStatus('อุปกรณ์นี้แสดงโหมด 3D สำรองได้ ขณะนี้ยังไม่มีการล็อกพื้นผิว AR จริง');
  startGame('practice');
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
