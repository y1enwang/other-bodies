
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { io } from 'socket.io-client';


// 01. SCENE — 三维世界

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080c0a);
scene.fog = new THREE.FogExp2(0x080c0a, 0.0010);


// 02. CAMERA — 萤火虫的眼睛

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.05,
  2000
);


// 03. RENDERER — 渲染器

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 1.5)
);

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);


document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.replaceChildren(renderer.domElement);
renderer.domElement.style.display = 'block';
// BLOOM — 生物发光效果

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;

const composer = new EffectComposer(renderer);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(
    window.innerWidth,
    window.innerHeight
  ),
  0.8,
  0.4,
  1.0
);

composer.addPass(bloomPass);
composer.addPass(new OutputPass());


// 04. CONTROLS — 第一人称控制

const controls = new PointerLockControls(
  camera,
  renderer.domElement
);

controls.pointerSpeed = 0.65;

const keys = {};
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();

const spawnPosition = new THREE.Vector3();
const spawnTarget = new THREE.Vector3();

let worldRadius = 300;
let modelReady = false;
let sculptureModel = null;


// 05. INTERFACE — 游戏入口

const menu = document.createElement('div');

Object.assign(menu.style, {
  position: 'fixed',
  inset: '0',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.45)',
  color: '#170bef',
  fontFamily: 'Georgia, serif',
  textAlign: 'center',
  zIndex: '10'
});


menu.innerHTML = `

<style>

  @font-face {
    font-family: 'Sprykski';
    src: url('${import.meta.env.BASE_URL}fonts/Sprykski.otf');
  }

  #title-screen {
    cursor: pointer;
    width: 100%;
    transition: opacity 1s ease;
  }

  .alien-title {
    font-family: 'Sprykski', sans-serif;
    font-size: clamp(45px, 12vw, 140px);
    font-weight: normal;
    color: #2100f4;
    margin: 0;
  }

  .english-title {
    font-family: Arial, sans-serif;
    font-size: 20px;
    letter-spacing: 6px;
    margin-top: 30px;
  }

  #narration-screen {
    display: none;
    max-width: 650px;
    padding: 20px;
  }

  .narration-line {
    font-size: 20px;
    line-height: 1.8;
    opacity: 0;
    animation: appear 2s ease forwards;
  }

  @keyframes appear {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  #entry-actions {
    opacity: 0;
    animation: appear 1.5s ease 5s forwards;
  }

  #enter {
  font-family: 'Arial',sans-serif;
  font-size: 12px;
  font-weight: normal;
  color: #888888;
  background: #252525;
  border: 1px solid #c5dce0;
  border-radius: 0px;
  width: 165px;
  height: 48px;
  letter-spacing: 6px;
  cursor: pointer;
  margin-top: 30px;
  transition: all 0.4s ease;
}

</style>


<!-- TITLE SCREEN -->

<div id="title-screen">

  <h1 class="alien-title">
    OTHER BODIES
  </h1>

 <p class="english-title">
  OTHER BODIES
</p>

<p style="
  font-family: 'Sprykski', sans-serif;
  font-size: 30px;
  font-weight: normal;
  letter-spacing: 4px;
  color: #00004c;
  margin-top: 40px;
">
  YIEN WANG
</p>

</div>


<!-- NARRATION SCREEN -->

<div id="narration-screen">

  <p class="narration-line"
     style="animation-delay:0s">
    Leave behind your familiar human form.
  </p>

  <p class="narration-line"
     style="animation-delay:2s">
    You are now a tiny being of light,
  </p>

  <p class="narration-line"
     style="animation-delay:3s">
    navigating another body.
  </p>

  <div id="entry-actions" inert>

    <button id="enter">
      LOADING SCULPTURE...
    </button>

    <div style="
  display:flex;
  justify-content:center;
  gap:60px;
  margin-top:35px;
  font-family:Arial,sans-serif;
  font-size:12px;
  line-height:2.5;
  color:#929fa3;
  text-align:left;
">

  <div>
    <p style="color:#c5dce0;letter-spacing:10px">
    
    </p>

    WASD — Move<br>
    Q / E — Descend / Ascend<br>
    SHIFT — Accelerate
  </div>

  <div>
    <p style="color:#c5dce0;letter-spacing:3px">
       
    </p>

    MOUSE — Observe<br>
    F — Lightsource<br>
    G — Spotting
  </div>

</div>

<p style="
  font-size:11px;
  color:#929fa3;
  margin-top:25px;
">
  R — Reset　 ·　 ESC — Pause
</p>

  </div>

</div>

`;

document.body.appendChild(menu);

// MOBILE DEVICE NOTICE

if (window.matchMedia('(pointer: coarse)').matches) {

  const mobileNotice = document.createElement('div');

  Object.assign(mobileNotice.style, {
    position: 'fixed',
    inset: '0',
    background: '#050505',
    color: '#c5dce0',
    zIndex: '9999',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    textAlign: 'center',
    padding: '30px',
    fontFamily: 'Arial, sans-serif',
    lineHeight: '1.8'
  });

  mobileNotice.innerHTML = `
    <h1 style="font-family:Sprykski;font-size:42px">
      OTHER BODIES
    </h1>

    <p>OTHER BODIES</p>

    <p>Y1enW</p>

    <p style="margin-top:40px;font-size:14px">
      This experience is designed for desktop exploration.
      <br><br>
      Please visit on a computer with a keyboard and mouse.
    </p>
  `;

  document.body.appendChild(mobileNotice);

}

// AMBIENT SOUND

const audioContext = new AudioContext();

const musicVolume = 0.15;
const crossfadeDuration = 5;

async function startAmbientSound() {

  await audioContext.resume();

  const response = await fetch(
    import.meta.env.BASE_URL + 'audio/ambient.mp3'
  );

  const audioData = await response.arrayBuffer();
  const original = await audioContext.decodeAudioData(audioData);

  const fade = Math.min(
    Math.floor(crossfadeDuration * original.sampleRate),
    Math.floor(original.length / 3)
  );

  const loopLength = original.length - fade;

  const smoothBuffer = audioContext.createBuffer(
    original.numberOfChannels,
    loopLength,
    original.sampleRate
  );

  for (let channel = 0;
       channel < original.numberOfChannels;
       channel++) {

    const input = original.getChannelData(channel);
    const output = smoothBuffer.getChannelData(channel);

    output.set(input.subarray(0, loopLength));

    for (let i = 0; i < fade; i++) {

      const mix = i / fade;

      output[i] =
        input[loopLength + i] * (1 - mix) +
        input[i] * mix;

    }

  }

  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();

  source.buffer = smoothBuffer;
  source.loop = true;

  source.connect(gain);
  gain.connect(audioContext.destination);

  gain.gain.value = 0;

  source.start();

  gain.gain.linearRampToValueAtTime(
    musicVolume,
    audioContext.currentTime + 3
  );

}



// INTRO ANIMATION

const titleScreen = document.getElementById('title-screen');
const narrationScreen = document.getElementById('narration-screen');
const entryActions = document.getElementById('entry-actions');

titleScreen.addEventListener('click', () => {

  startAmbientSound().catch(console.warn);

  titleScreen.style.opacity = '0';
  titleScreen.style.pointerEvents = 'none';

  setTimeout(() => {

    titleScreen.style.display = 'none';
    narrationScreen.style.display = 'block';

    setTimeout(() => {
      entryActions.inert = false;
    }, 5000);

  }, 1000);

}, { once: true });


const enterButton = document.getElementById('enter');
enterButton.disabled = true;

enterButton.addEventListener('click', () => {
  if (modelReady) controls.lock();
});

controls.addEventListener('lock', () => {
  menu.style.display = 'none';
});

function clearMovement() {
  Object.keys(keys).forEach(key => {
    keys[key] = false;
  });
  velocity.set(0, 0, 0);
}

controls.addEventListener('unlock', () => {
  menu.style.display = 'flex';
  clearMovement();
});

window.addEventListener('blur', clearMovement);


// 06. KEYBOARD — 键盘控制

window.addEventListener('keydown', (event) => {

  keys[event.code] = true;

  if (event.code === 'KeyR' && modelReady) {

    camera.position.copy(spawnPosition);
    camera.lookAt(spawnTarget);
    velocity.set(0, 0, 0);

  }

});

window.addEventListener('keyup', (event) => {

  keys[event.code] = false;

});



// 07. LIGHTING — 萤火虫与环境光

// Ambient Light — 微弱环境光
const ambientLight = new THREE.AmbientLight(
  0xffffff,
  0.37
);

scene.add(ambientLight);


// Main Light — 微弱轮廓光
const mainLight = new THREE.DirectionalLight(
  0xc3c8b8,
  0.35
);

mainLight.position.set(50, 100, 80);
scene.add(mainLight);


// Fill Light — 冷色辅助光
const fillLight = new THREE.DirectionalLight(
  0x6699aa,
  0.15
);

fillLight.position.set(-50, 20, -50);
scene.add(fillLight);


// Firefly Light — 玩家自己的光源
const fireflyLight = new THREE.PointLight(
  0xffe5b0,
  360,
  24,
  2.8
);


// Attach light to the camera
// 将光源绑定到玩家视角

camera.add(fireflyLight);
scene.add(camera);
ambientLight.intensity = 0.04;
fireflyLight.color.set("#ebddc1");
fireflyLight.intensity = 200;
fireflyLight.distance = 24;
fireflyLight.decay = 2.8;

// F — Turn the firefly light on or off

window.addEventListener('keydown', (event) => {

  if (
    event.code === 'KeyF' &&
    !event.repeat &&
    controls.isLocked
  ) {

    fireflyLight.visible = !fireflyLight.visible;

  }

});


// ENVIRONMENTAL PARTICLES — 环境漂浮粒子

let environmentalParticles = null;

const particleCount = 1000;


// Create a soft particle texture
// 创建柔和的粒子纹理

function createParticleTexture() {

  const canvas = document.createElement('canvas');

  canvas.width = 64;
  canvas.height = 64;

  const ctx = canvas.getContext('2d');

  const gradient = ctx.createRadialGradient(
    32, 32, 0,
    32, 32, 32
  );

  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);

  return new THREE.CanvasTexture(canvas);

}


// Create particles around the sculpture
// 在雕塑周围生成粒子

function createEnvironmentalParticles(box) {

  const positions = new Float32Array(
    particleCount * 3
  );

  const size = box.getSize(new THREE.Vector3());

  const padding = 25;

  for (let i = 0; i < particleCount; i++) {

    positions[i * 3] =
      box.min.x - padding +
      Math.random() * (size.x + padding * 2);

    positions[i * 3 + 1] =
      box.min.y - padding +
      Math.random() * (size.y + padding * 2);

    positions[i * 3 + 2] =
      box.min.z - padding +
      Math.random() * (size.z + padding * 2);

  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3)
  );

  const material = new THREE.PointsMaterial({

    color: 0xebddc1,

    size: 0.40,

    map: createParticleTexture(),

    transparent: true,

    opacity: 0.35,

    depthWrite: false,

    sizeAttenuation: true

  });

  environmentalParticles = new THREE.Points(
    geometry,
    material
  );

  scene.add(environmentalParticles);

}


// Animate particles 

function updateEnvironmentalParticles(time, delta) {

  if (!environmentalParticles) return;

  environmentalParticles.rotation.y +=
    delta * 0.003;

  environmentalParticles.position.y =
    Math.sin(time * 0.12) * 0.8;

}


// 08. SCULPTURE — 加载巨型雕塑

const loader = new GLTFLoader();

loader.load(

  import.meta.env.BASE_URL + 'models/sculpture.glb',

  function (gltf) {

    const sculpture = gltf.scene;

    const box = new THREE.Box3()
      .setFromObject(sculpture);

    const size = box.getSize(
      new THREE.Vector3()
    );

    // Sculpture height — 雕塑高度
    const targetHeight = 300;

    sculpture.scale.multiplyScalar(
      targetHeight / Math.max(size.y, 0.0001)
    );

    // Center the sculpture — 雕塑居中
    box.setFromObject(sculpture);

    const center = box.getCenter(
      new THREE.Vector3()
    );

    sculpture.position.sub(center);

    scene.add(sculpture);

    sculptureModel = sculpture;
    sculptureModel.updateMatrixWorld(true);

    // Measure the enlarged sculpture
    box.setFromObject(sculpture);

    const sphere = box.getBoundingSphere(
      new THREE.Sphere()
    );

    // Set the player's starting position
    // 设置萤火虫出生位置

    
    // RANDOM SPAWN — 随机出生位置

const spawnSide = Math.floor(Math.random() * 4);

const spawnHeight = THREE.MathUtils.lerp(
  box.min.y,
  box.max.y,
  0.2 + Math.random() * 0.5
);

const spawnX = THREE.MathUtils.lerp(
  box.min.x,
  box.max.x,
  Math.random()
);

const spawnZ = THREE.MathUtils.lerp(
  box.min.z,
  box.max.z,
  Math.random()
);

const spawnPadding = 12;

switch (spawnSide) {

  case 0:
    spawnPosition.set(
      spawnX,
      spawnHeight,
      box.max.z + spawnPadding
    );
    break;

  case 1:
    spawnPosition.set(
      spawnX,
      spawnHeight,
      box.min.z - spawnPadding
    );
    break;

  case 2:
    spawnPosition.set(
      box.max.x + spawnPadding,
      spawnHeight,
      spawnZ
    );
    break;

  case 3:
    spawnPosition.set(
      box.min.x - spawnPadding,
      spawnHeight,
      spawnZ
    );
    break;

}

  ///facing the sculpture
    spawnTarget.set(0, -5, 0);

    camera.position.copy(spawnPosition);
    camera.lookAt(spawnTarget);

    worldRadius = Math.max(
  300,
  sphere.radius * 3,
  spawnPosition.length() + 30
);

    camera.far = worldRadius * 4;
    camera.updateProjectionMatrix();

    createEnvironmentalParticles(box);

    modelReady = true;
    enterButton.disabled = false;
    enterButton.textContent = 'CONTINUE';

    console.log('Sculpture loaded successfully!');

  },

  function (progress) {

    if (progress.total > 0) {

      const percent = Math.round(
        progress.loaded / progress.total * 100
      );

      enterButton.textContent =
        `LOADING ${percent}%`;

    }

  },

  function (error) {

    enterButton.textContent = 'LOADING FAILED';
    console.error(error);

  }

);


// BIOLUMINESCENCE — 生物发光器官

const glowNodes = [];
const savedGlowPositions = [];

const raycaster = new THREE.Raycaster();
raycaster.far = 40;

const glowGeometry = new THREE.SphereGeometry(
  0.05,
  12,
  8
);


// Create a glowing organ
// 创建发光器官

function createGlowNode(position) {

 const material = new THREE.MeshStandardMaterial({
  color: 0x124536,
  emissive: 0xebddc1,
  emissiveIntensity: 4.0,
  roughness: 0.4
});

  const node = new THREE.Mesh(
    glowGeometry,
    material
  );

  node.position.copy(position);

  scene.add(node);

  glowNodes.push(node);

}


// G — Place a glowing organ
// 放置发光器官

window.addEventListener('keydown', (event) => {

  if (
    event.code !== 'KeyG' ||
    event.repeat ||
    !controls.isLocked ||
    !sculptureModel
  ) return;

  camera.updateMatrixWorld(true);

  raycaster.setFromCamera(
    new THREE.Vector2(0, 0),
    camera
  );

  const hits = raycaster.intersectObject(
    sculptureModel,
    true
  );

  if (hits.length === 0) return;

  const position = hits[0].point.clone();

  position.addScaledVector(
    raycaster.ray.direction,
    -0.2
  );

  createGlowNode(position);

  savedGlowPositions.push(
    position.toArray()
  );

  console.log(
    'Glow positions:',
    JSON.stringify(savedGlowPositions)
  );
  

});


// PROXIMITY RESPONSE — 生物感知系统

function updateBioluminescence(time, delta) {

  glowNodes.forEach((node, index) => {

    const distance = camera.position.distanceTo(node.position);
    const activationRadius = 27;

    const proximity = THREE.MathUtils.clamp(
      1 - distance / activationRadius, 0, 1
    );

    const pulse = 0.5 + 0.5 * Math.sin(time * 5.6 + index);

    const minBrightness = 0.03;
    const maxBrightness = 1.0;

    const targetIntensity = minBrightness +
      proximity * (maxBrightness - minBrightness) *
      (0.674 + pulse * 0.326);

    node.material.emissiveIntensity = THREE.MathUtils.lerp(
      node.material.emissiveIntensity,
      targetIntensity,
      1 - Math.exp(-3 * delta)
    );

  });

}




// 09. FLIGHT SYSTEM — 自由飞行系统



function updateFlight(delta) {

  if (!controls.isLocked || !modelReady) return;

  // Get the direction the player is looking
  camera.getWorldDirection(forward);

  // Get the camera's right direction
  right.set(1, 0, 0);
  right.applyQuaternion(camera.quaternion);

  direction.set(0, 0, 0);

  if (keys.KeyW) direction.add(forward);
  if (keys.KeyS) direction.sub(forward);

  if (keys.KeyD) direction.add(right);
  if (keys.KeyA) direction.sub(right);

  if (keys.KeyE) direction.y += 1;
  if (keys.KeyQ) direction.y -= 1;

  // Flight speed — 飞行速度
  const speed =
    keys.ShiftLeft || keys.ShiftRight ? 24 : 8;

  direction.normalize();
  direction.multiplyScalar(speed);

  // Smooth acceleration — 平滑加速
  velocity.lerp(
    direction,
    1 - Math.exp(-4 * delta)
  );

  // Move the player — 移动玩家
  camera.position.addScaledVector(
    velocity,
    delta
  );

  // World boundary — 世界边界
  camera.position.clampLength(0, worldRadius);

}


// MULTIPLAYER — 多人萤火虫系统

const socket = io();

const remotePlayers = new Map();



// 01. FIREFLY APPEARANCE
// 其他萤火虫的外观

const remoteGeometry = new THREE.SphereGeometry(
  0.15,
  12,
  8
);

const remoteMaterial = new THREE.MeshStandardMaterial({

  color: 0xebddc1,

  emissive: 0xebddc1,

  emissiveIntensity: 4.0,

  roughness: 0.5

});


// 02. CREATE REMOTE PLAYER
// 创建其他玩家

function createRemotePlayer(id, data) {

  const firefly = new THREE.Mesh(
    remoteGeometry,
    remoteMaterial
  );

  firefly.position.set(
    data.x,
    data.y,
    data.z
  );

  scene.add(firefly);

  remotePlayers.set(id, {

    mesh: firefly,

    target: firefly.position.clone()

  });

}


// 03. RECEIVE PLAYER POSITION
// 接收其他玩家的位置


function receiveRemotePlayer(data) {

  if (data.id === socket.id) return;

  if (!remotePlayers.has(data.id)) {

    createRemotePlayer(data.id, data);

  }

  const player = remotePlayers.get(data.id);

  player.target.set(
    data.x,
    data.y,
    data.z
  );

  // Receive light status
  player.lightOn = data.lightOn !== false;

}



// 04. CONNECTION EVENTS
// 多人连接事件

socket.on('connect', () => {

  console.log(
    'Multiplayer connected:',
    socket.id
  );

});


socket.on('players:init', (players) => {

  Object.entries(players).forEach(([id, data]) => {

    receiveRemotePlayer({ id, ...data });

  });

});


socket.on('player:update', (data) => {

  receiveRemotePlayer(data);

});


// Remove disconnected players
// 移除离开的玩家

socket.on('player:left', (id) => {

  const player = remotePlayers.get(id);

  if (!player) return;

  scene.remove(player.mesh);

  remotePlayers.delete(id);

});


socket.on('disconnect', () => {

  remotePlayers.forEach(player => {

    scene.remove(player.mesh);

  });

  remotePlayers.clear();

});


socket.on('connect_error', (error) => {

  console.warn(
    'Multiplayer connection:',
    error.message
  );

});


// 05. SEND MY POSITION
// 发送自己的位置

let hasEnteredWorld = false;

controls.addEventListener('lock', () => {

  hasEnteredWorld = true;

});



setInterval(() => {

  if (
    !modelReady ||
    !hasEnteredWorld ||
    !socket.connected
  ) return;

  socket.volatile.emit('player:move', {

    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z,
    lightOn: fireflyLight.visible

  });

}, 100);



// 06. SMOOTH MOVEMENT 平滑飞行 （ 看到其他玩家）



function updateMultiplayer(delta) {

  remotePlayers.forEach(player => {

    player.mesh.position.lerp(
      player.target,
      1 - Math.exp(-10 * delta)
    );

    player.mesh.visible = player.lightOn !== false;

  });

}



// 10. RESIZE — 窗口适配

window.addEventListener('resize', () => {

  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  composer.setSize(
    window.innerWidth,
    window.innerHeight
  );

});




// 11. ANIMATION LOOP — 动画循环

let previousTime = performance.now();

renderer.setAnimationLoop((time) => {

  const delta = Math.max(
    0,
    Math.min((time - previousTime) / 1000, 0.05)
  );

  previousTime = time;

updateFlight(delta);

updateBioluminescence(time / 1000, delta);
updateEnvironmentalParticles(time / 1000, delta);

updateMultiplayer(delta);

composer.render(delta);

});

