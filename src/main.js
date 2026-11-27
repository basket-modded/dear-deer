import * as THREE from 'three';
import './style.css';

const TAU = Math.PI * 2;
const WORLD_SIZE = 220;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const randomBetween = (a, b) => a + Math.random() * (b - a);
const choose = (array) => array[Math.floor(Math.random() * array.length)];
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function seededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function color(hex) {
  return new THREE.Color(hex);
}

function mat(hex, options = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: options.roughness ?? 0.9,
    metalness: options.metalness ?? 0,
    flatShading: options.flatShading ?? true,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    emissive: options.emissive,
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(radiusTop, radiusBottom, height, material, segments = 7) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinderBetween(start, end, radius, material, segments = 6) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const mesh = cylinder(radius, radius * 1.08, direction.length(), material, segments);
  mesh.position.copy(start).add(end).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function markOwner(root, owner) {
  root.traverse((child) => {
    if (child.isMesh) child.userData.owner = owner;
  });
}

function findOwner(object, key = 'owner') {
  let current = object;
  while (current) {
    if (current.userData && current.userData[key]) return current.userData[key];
    current = current.parent;
  }
  return null;
}

function makePlaidTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#772d29';
  context.fillRect(0, 0, 128, 128);
  context.fillStyle = '#3d2025';
  for (let i = -128; i < 256; i += 30) context.fillRect(i, 0, 11, 128);
  for (let i = -128; i < 256; i += 30) context.fillRect(0, i, 128, 11);
  context.fillStyle = 'rgba(220, 75, 50, .62)';
  for (let i = -128; i < 256; i += 30) context.fillRect(i + 12, 0, 4, 128);
  for (let i = -128; i < 256; i += 30) context.fillRect(0, i + 12, 128, 4);
  context.fillStyle = 'rgba(234, 147, 95, .24)';
  for (let i = -128; i < 256; i += 30) context.fillRect(i + 21, 0, 2, 128);
  for (let i = -128; i < 256; i += 30) context.fillRect(0, i + 21, 128, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.6, 1.6);
  return texture;
}

function makePaperTexture(base, fleck = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = base;
  context.fillRect(0, 0, 64, 64);
  context.globalAlpha = .14;
  for (let i = 0; i < 130; i += 1) {
    context.fillStyle = fleck;
    const x = Math.random() * 64;
    const y = Math.random() * 64;
    const size = Math.random() * 1.5 + .3;
    context.fillRect(x, y, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

class Soundscape {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = true;
    this.engineOscillator = null;
    this.engineGain = null;
    this.ambience = null;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      this.context = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.context.createGain();
      this.master.gain.value = .22;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') this.context.resume();
    if (!this.ambience) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 82;
      gain.gain.value = .018;
      oscillator.connect(gain).connect(this.master);
      oscillator.start();
      this.ambience = oscillator;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? .22 : 0, this.context.currentTime, .08);
    return this.enabled;
  }

  tone(frequency, duration = .12, type = 'triangle', gainAmount = .08, slide = 0) {
    if (!this.enabled) return;
    this.unlock();
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, frequency + slide), now + duration);
    gain.gain.setValueAtTime(gainAmount, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + .02);
  }

  noise(duration = .12, gainAmount = .12, filterFrequency = 1800) {
    if (!this.enabled) return;
    this.unlock();
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    gain.gain.value = gainAmount;
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }

  shot(kind) {
    if (kind === 'shotgun') {
      this.noise(.16, .3, 1200);
      this.tone(92, .2, 'sawtooth', .12, -55);
    } else if (kind === 'sniper') {
      this.noise(.21, .32, 900);
      this.tone(180, .25, 'square', .08, -130);
    } else if (kind === 'rpg') {
      this.noise(.3, .28, 750);
      this.tone(56, .34, 'sawtooth', .12, 120);
    } else {
      this.noise(.12, .2, 1800);
      this.tone(150, .12, 'square', .055, -80);
    }
  }

  impact() { this.tone(68, .16, 'triangle', .12, -32); }
  jump() { this.tone(265, .1, 'sine', .035, 120); }
  pickup() { this.tone(420, .13, 'sine', .045, 180); }

  engine(amount = 0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.engineOscillator) {
      this.engineOscillator = this.context.createOscillator();
      this.engineGain = this.context.createGain();
      this.engineOscillator.type = 'sawtooth';
      this.engineOscillator.frequency.value = 62;
      this.engineGain.gain.value = 0;
      this.engineOscillator.connect(this.engineGain).connect(this.master);
      this.engineOscillator.start();
    }
    this.engineOscillator.frequency.setTargetAtTime(59 + amount * 45, this.context.currentTime, .07);
    this.engineGain.gain.setTargetAtTime(amount ? .03 + amount * .025 : 0, this.context.currentTime, .08);
  }
}

class NetworkClient {
  constructor(callbacks = {}) {
    this.socket = null;
    this.callbacks = callbacks;
    this.room = '';
    this.connected = false;
    this.connectTimer = null;
    this.peerId = '';
  }

  connect(room, name, isPrivate = false) {
    this.room = room;
    if (!window.location.host || window.location.protocol === 'file:') {
      this.callbacks.status?.('offline');
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const query = new URLSearchParams({ room, name, private: isPrivate ? '1' : '0' });
    try {
      this.socket = new WebSocket(`${protocol}//${window.location.host}/api/room?${query.toString()}`);
      this.connectTimer = window.setTimeout(() => {
        if (!this.connected) {
          this.socket?.close();
          this.callbacks.status?.('offline');
        }
      }, 3500);
      this.socket.addEventListener('open', () => {
        this.connected = true;
        window.clearTimeout(this.connectTimer);
        this.callbacks.status?.('online');
        this.send({ type: 'hello', room, name, private: isPrivate });
      });
      this.socket.addEventListener('message', (event) => {
        try { this.callbacks.message?.(JSON.parse(event.data)); } catch { /* malformed radio */ }
      });
      this.socket.addEventListener('close', () => {
        this.connected = false;
        this.callbacks.status?.('offline');
      });
      this.socket.addEventListener('error', () => this.callbacks.status?.('offline'));
    } catch {
      this.callbacks.status?.('offline');
    }
  }

  send(payload) {
    if (this.connected && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(payload));
  }

  close() {
    this.socket?.close();
    this.socket = null;
    this.connected = false;
  }
}

const WEAPONS = [
  { name: 'COACH SHOTGUN', short: 'SHOTGUN', kind: 'shotgun', ammo: 8, damage: 32, range: 34, pellets: 7, spread: .055, cooldown: .68, icon: '▰' },
  { name: 'BACKWOODS RIFLE', short: 'RIFLE', kind: 'rifle', ammo: 6, damage: 70, range: 115, pellets: 1, spread: .008, cooldown: .9, icon: '╱' },
  { name: 'LOOKOUT SNIPER', short: 'SNIPER', kind: 'sniper', ammo: 4, damage: 125, range: 220, pellets: 1, spread: .001, cooldown: 1.3, icon: '⌁' },
  { name: 'HILLTOP RPG', short: 'RPG', kind: 'rpg', ammo: 3, damage: 115, range: 130, pellets: 1, spread: 0, cooldown: 1.5, icon: '➤' },
  { name: 'STICK OF MAYHEM', short: 'DYNAMITE', kind: 'dynamite', ammo: 5, damage: 145, range: 60, pellets: 1, spread: 0, cooldown: 1.15, icon: '▥' },
];

const SPECIES = {
  buck: { label: 'BUCK', size: 1.05, body: '#9b633d', neck: '#a87149', leg: '#64432f', hp: 100, speed: 2.7, antler: true },
  doe: { label: 'DOE', size: .98, body: '#9d704d', neck: '#b0835c', leg: '#684933', hp: 85, speed: 3.1, antler: false },
  fawn: { label: 'FAWN', size: .72, body: '#b67b4b', neck: '#bf8953', leg: '#79523a', hp: 55, speed: 3.7, antler: false, spots: true },
  moose: { label: 'MOOSE', size: 1.45, body: '#6d4932', neck: '#684631', leg: '#40372f', hp: 175, speed: 2.25, antler: true, broad: true },
  elk: { label: 'ELK', size: 1.28, body: '#a56a3a', neck: '#ab7040', leg: '#68442e', hp: 135, speed: 2.55, antler: true },
};

class Game {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.scene = new THREE.Scene();
    this.scene.background = color('#8090b1');
    this.scene.fog = new THREE.Fog('#8090b1', 48, 210);
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, .1, 500);
    this.camera.position.set(0, 4, 10);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.clock = new THREE.Clock();
    this.time = 0;
    this.worldTime = .23;
    this.playing = false;
    this.paused = false;
    this.rng = seededRandom(1098);
    this.audio = new Soundscape();
    this.network = new NetworkClient({
      status: (status) => this.setNetworkStatus(status),
      message: (message) => this.handleNetworkMessage(message),
    });
    this.input = { keys: new Set(), mouseX: 0, mouseY: 0, left: false, right: false };
    this.yaw = 0;
    this.pitch = -.1;
    this.player = null;
    this.animals = [];
    this.trees = [];
    this.vehicles = [];
    this.clouds = [];
    this.projectiles = [];
    this.effects = [];
    this.stumps = [];
    this.remotePlayers = new Map();
    this.hasStarted = false;
    this.sun = null;
    this.ambientLight = null;
    this.pausedAt = 0;
    this.stats = { kills: 0, hits: 0, distance: 0, chaos: 0, shots: 0 };
    this.currentWeapon = 0;
    this.ammo = WEAPONS.map((weapon) => weapon.ammo);
    this.shotCooldown = 0;
    this.interactionTarget = null;
    this.objective = 0;
    this.lastUiUpdate = 0;
    this.lastNetworkUpdate = 0;
    this.vehicleCameraShake = 0;
    this.setupLights();
    this.buildWorld();
    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.animate();
  }

  setupLights() {
    this.ambientLight = new THREE.HemisphereLight('#d6e1eb', '#3d4c3f', 1.55);
    this.scene.add(this.ambientLight);
    this.sun = new THREE.DirectionalLight('#ffe1ae', 3.2);
    this.sun.position.set(-48, 85, 35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 180;
    this.sun.shadow.camera.left = -80;
    this.sun.shadow.camera.right = 80;
    this.sun.shadow.camera.top = 80;
    this.sun.shadow.camera.bottom = -80;
    this.scene.add(this.sun);
    const moon = new THREE.DirectionalLight('#8198d3', .25);
    moon.position.set(55, 48, -80);
    this.scene.add(moon);
  }

  buildWorld() {
    this.makeSky();
    const groundMaterial = new THREE.MeshStandardMaterial({
      map: makePaperTexture('#70885d', '#dce1c0'),
      roughness: 1,
      flatShading: true,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 1, 1), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.makeMountains();
    this.makeWater();
    this.makeRoads();
    this.makeLandmarks();

    const treeSpots = [
      [-82, -76, 1.2], [-67, -62, .9], [-50, -73, 1.05], [-32, -82, 1.15], [-7, -78, .9], [22, -76, 1.2], [48, -72, .94], [73, -63, 1.2], [87, -44, .85],
      [-98, -25, .9], [-90, -7, 1.15], [-83, 15, .92], [-103, 33, 1.14], [-76, 48, 1.25], [-56, 58, .9], [60, 51, 1.1], [79, 34, .9], [94, 18, 1.15], [86, -3, .95],
      [-101, 65, 1.3], [-33, 69, 1.1], [14, 68, 1.15], [38, 78, .95], [75, 72, 1.3], [101, 64, .9],
    ];
    for (const [x, z, scale] of treeSpots) this.createTree(x, z, scale);
    for (let i = 0; i < 68; i += 1) {
      const x = Math.floor(this.rng() * 190 - 95);
      const z = Math.floor(this.rng() * 175 - 78);
      if (Math.abs(x) < 17 && z > -42 && z < 35) continue;
      if (Math.abs(x - 37) < 22 && Math.abs(z - 2) < 18) continue;
      this.createTree(x, z, .68 + this.rng() * .55);
    }

    this.createAnimals();
    this.createVehicle('jeep', -7, 6, .05);
    this.createVehicle('jeep', 43, -17, -.9);
    this.createVehicle('bike', 12, 13, .4);
    this.player = this.createPlayer('Ridge Runner', true);
    this.player.position.set(0, 0, 9);
    this.scene.add(this.player);
  }

  makeSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(205, 24, 12),
      new THREE.MeshBasicMaterial({ color: '#8294b7', side: THREE.BackSide, fog: false }),
    );
    this.scene.add(sky);
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(7, 20), new THREE.MeshBasicMaterial({ color: '#ffe1a2', transparent: true, opacity: .95 }));
    sunDisc.position.set(-64, 92, -105);
    sunDisc.lookAt(this.camera.position);
    this.scene.add(sunDisc);
    const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 16), new THREE.MeshBasicMaterial({ color: '#d8e0eb', transparent: true, opacity: .55 }));
    moonDisc.position.set(87, 67, -110);
    moonDisc.lookAt(this.camera.position);
    this.scene.add(moonDisc);
    for (let i = 0; i < 13; i += 1) {
      const cloud = new THREE.Group();
      const cloudMaterial = mat('#d7e0e3', { transparent: true, opacity: .19, flatShading: true });
      for (let j = 0; j < 4; j += 1) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(5 + this.rng() * 4, 0), cloudMaterial);
        puff.position.set(j * 5 - 8, this.rng() * 2, this.rng() * 3);
        puff.scale.y = .46;
        cloud.add(puff);
      }
      cloud.position.set(this.rng() * 210 - 105, 38 + this.rng() * 27, this.rng() * 80 - 95);
      cloud.scale.setScalar(.65 + this.rng() * .8);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  makeMountains() {
    const mountainColors = ['#5d6f71', '#657879', '#53686a', '#78898a'];
    const far = [
      [-96, -35, 28, 26], [-73, -57, 35, 31], [-40, -69, 30, 30], [-8, -66, 42, 36], [28, -63, 29, 26], [60, -52, 37, 33], [93, -38, 28, 30],
      [-95, 64, 35, 32], [-61, 75, 28, 27], [-26, 79, 41, 39], [18, 77, 34, 31], [57, 73, 43, 35], [94, 76, 28, 27],
    ];
    far.forEach(([x, z, r, h], index) => {
      const mountain = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat(mountainColors[index % mountainColors.length]));
      body.position.y = h / 2 - 1;
      body.rotation.y = this.rng() * .4;
      mountain.add(body);
      if (index % 2 === 0) {
        const snow = new THREE.Mesh(new THREE.ConeGeometry(r * .31, h * .45, 7), mat('#cbd1cb'));
        snow.position.y = h * .66;
        snow.rotation.y = body.rotation.y;
        mountain.add(snow);
      }
      mountain.position.set(x, -2, z);
      mountain.rotation.y = this.rng() * TAU;
      this.scene.add(mountain);
    });
    const ridgeMaterial = mat('#506b62');
    for (let i = 0; i < 15; i += 1) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(13 + this.rng() * 12, 16 + this.rng() * 16, 6), ridgeMaterial);
      ridge.position.set(this.rng() * 190 - 95, 5, this.rng() > .5 ? -49 - this.rng() * 33 : 53 + this.rng() * 27);
      ridge.rotation.y = this.rng() * TAU;
      this.scene.add(ridge);
    }
  }

  makeWater() {
    const waterMaterial = new THREE.MeshStandardMaterial({ color: '#5289a0', roughness: .32, metalness: .03, transparent: true, opacity: .86, flatShading: true });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(23, 12), waterMaterial);
    lake.rotation.x = -Math.PI / 2;
    lake.scale.set(1.4, .7, 1);
    lake.position.set(60, .055, 24);
    lake.receiveShadow = true;
    this.scene.add(lake);
    const river = new THREE.Mesh(new THREE.PlaneGeometry(13, 110, 1, 1), new THREE.MeshStandardMaterial({ color: '#5a95aa', transparent: true, opacity: .84, roughness: .25 }));
    river.rotation.x = -Math.PI / 2;
    river.rotation.z = -.24;
    river.position.set(35, .06, -22);
    this.scene.add(river);
    for (let i = 0; i < 16; i += 1) {
      const reed = new THREE.Group();
      const reedMaterial = mat(i % 2 ? '#738d5d' : '#829a61');
      const stem = cylinder(.035, .05, .8 + this.rng() * .6, reedMaterial, 4);
      stem.position.y = .5;
      reed.add(stem);
      reed.position.set(54 + this.rng() * 31, 0, 9 + this.rng() * 28);
      reed.rotation.z = this.rng() * .2 - .1;
      this.scene.add(reed);
    }
  }

  makeRoads() {
    const roadMaterial = new THREE.MeshStandardMaterial({ map: makePaperTexture('#78684f', '#d2c19b'), color: '#746349', roughness: 1, flatShading: true });
    const createRoad = (x, z, width, length, angle) => {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(width, length), roadMaterial);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = angle;
      road.position.set(x, .018, z);
      road.receiveShadow = true;
      this.scene.add(road);
      for (let i = 0; i < 10; i += 1) {
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(.14 + this.rng() * .2, 0), mat('#9a8665'));
        stone.position.set(x + (this.rng() - .5) * width * .7, .08, z + (this.rng() - .5) * length);
        this.scene.add(stone);
      }
    };
    createRoad(0, -7, 7, 156, .02);
    createRoad(31, -5, 6, 87, -.55);
    createRoad(-31, 39, 5.5, 67, .91);
    createRoad(3, 57, 5, 63, 1.2);
  }

  makeLandmarks() {
    this.createCabin(-39, 26);
    this.createWatchTower(-62, -14);
    this.createBridge(54, -26);
    this.createCamp(15, -34);
    this.createSign(-9, -1, 'PAPER TRAIL');
    this.createSign(28, 32, 'MOOSE COUNTRY');
  }

  createCabin(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const wood = mat('#76503a');
    const woodLight = mat('#a06b47');
    const dark = mat('#47372f');
    const base = box(10, 5.2, 7.5, wood, 0, 2.6, 0);
    group.add(base);
    for (let i = 0; i < 5; i += 1) {
      const log = box(10.25, .16, 7.75, woodLight, 0, .65 + i * .92, 0);
      group.add(log);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.5, 4.8, 4), mat('#8e5e3f'));
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = .72;
    roof.position.y = 6.6;
    group.add(roof);
    group.add(box(1.45, 2.7, .16, dark, 0, 1.4, -3.82));
    group.add(box(2.4, 1.6, .13, mat('#7ba1a1'), -2.8, 2.9, -3.84));
    group.add(box(2.4, 1.6, .13, mat('#7ba1a1'), 2.8, 2.9, -3.84));
    group.add(box(1.9, .15, .28, woodLight, 0, 3, -3.99));
    const chimney = box(.9, 2.2, .9, dark, 2.5, 7, .2);
    group.add(chimney);
    group.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    this.scene.add(group);
  }

  createWatchTower(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const wood = mat('#79553e');
    const darkWood = mat('#503c32');
    [-2.2, 2.2].forEach((xx) => [-1.5, 1.5].forEach((zz) => {
      const leg = box(.35, 9, .35, wood, xx, 4.5, zz);
      leg.rotation.z = xx > 0 ? -.06 : .06;
      group.add(leg);
    }));
    group.add(box(6.2, .38, 5, wood, 0, 8.5, 0));
    group.add(box(6.8, .35, 5.5, darkWood, 0, 10.1, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.6, 4), mat('#80553d'));
    roof.position.y = 11.8;
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = .7;
    group.add(roof);
    for (let i = 0; i < 3; i += 1) group.add(box(.15, 1.7, 5.1, darkWood, -2.9 + i * 2.9, 9.4, 0));
    this.scene.add(group);
  }

  createBridge(x, z) {
    const group = new THREE.Group();
    group.position.set(x, .5, z);
    group.rotation.y = -.15;
    const wood = mat('#986544');
    const dark = mat('#5c4435');
    for (let i = -5; i <= 5; i += 1) group.add(box(.8, .32, 8, wood, i * .8, 0, 0));
    [-3.2, 3.2].forEach((zz) => {
      group.add(box(9, .25, .26, dark, 0, 1.2, zz));
      group.add(box(9, .25, .26, dark, 0, 1.2, -zz));
      for (let i = -3; i <= 3; i += 1) group.add(cylinderBetween(vec(i * 1.2, .15, zz), vec(i * 1.2, 1.2, zz), .07, dark, 5));
    });
    this.scene.add(group);
  }

  createCamp(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const rockMaterial = mat('#777d75');
    for (let i = 0; i < 7; i += 1) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(.7 + this.rng() * .35, 0), rockMaterial);
      rock.position.set(Math.cos(i / 7 * TAU) * 2.1, .55, Math.sin(i / 7 * TAU) * 2.1);
      rock.scale.y = .65;
      group.add(rock);
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(.45, 1.5, 5), mat('#e28c46', { emissive: '#e06a2c', emissiveIntensity: 1.2 }));
    fire.position.y = 1.2;
    group.add(fire);
    const glow = new THREE.PointLight('#ff8a4e', 2.4, 11, 2);
    glow.position.y = 1.4;
    group.add(glow);
    const cooler = box(2.1, .7, 1.2, mat('#527d83'), 4, .45, 1.2);
    group.add(cooler);
    this.scene.add(group);
  }

  createSign(x, z, text) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.add(box(.22, 2.5, .22, mat('#634738'), 0, 1.25, 0));
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = '#8d6045'; context.fillRect(0, 0, 256, 64);
    context.fillStyle = '#e8d6aa'; context.font = 'bold 25px monospace'; context.textAlign = 'center'; context.fillText(text, 128, 40);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.7, .9), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide }));
    sign.position.y = 2.3;
    group.add(sign);
    this.scene.add(group);
  }

  createTree(x, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = this.rng() * TAU;
    group.scale.setScalar(scale);
    group.userData = { entityType: 'tree', health: 1, broken: false, falling: false, fallProgress: 0 };
    const trunkMaterial = mat(choose(['#5e4434', '#70503a', '#664735']));
    const greenMaterials = [mat('#456a4f'), mat('#527953'), mat('#5f8358'), mat('#3d604a')];
    const trunk = cylinder(.38, .58, 4.3, trunkMaterial, 6);
    trunk.position.y = 2.15;
    group.add(trunk);
    const lower = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.9, 7), greenMaterials[0]);
    lower.position.y = 4.2;
    group.add(lower);
    const middle = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.4, 7), greenMaterials[1]);
    middle.position.y = 6.3;
    group.add(middle);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.08, 2.8, 7), greenMaterials[2]);
    top.position.y = 8.15;
    group.add(top);
    const paperEdge = box(1.8, .1, .18, mat('#789260'), 0, 5.2, -1.42);
    group.add(paperEdge);
    markOwner(group, group);
    this.trees.push(group);
    this.scene.add(group);
    return group;
  }

  createAnimals() {
    const placements = [
      ['buck', -23, -27], ['doe', -17, -24], ['fawn', -12, -27], ['doe', 25, -42], ['buck', 32, -39],
      ['elk', -60, 8], ['moose', 68, -9], ['fawn', 72, 2], ['doe', 80, 5], ['elk', 63, 48], ['moose', -66, 52],
      ['buck', 18, 48], ['doe', 25, 52], ['fawn', 21, 55], ['elk', -45, -53], ['doe', -53, -49], ['moose', 46, 60],
    ];
    placements.forEach(([species, x, z]) => this.createDeer(species, x, z));
  }

  createDeer(speciesName, x, z) {
    const spec = SPECIES[speciesName];
    const scale = spec.size;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = this.rng() * TAU;
    group.scale.setScalar(scale);
    group.userData = {
      entityType: 'animal', species: speciesName, label: spec.label, hp: spec.hp, maxHp: spec.hp,
      state: 'idle', target: vec(x, 0, z), stateTime: this.rng() * 4, ragdoll: null, hitFlash: 0,
      baseX: x, baseZ: z, legs: [], owner: group,
    };
    const bodyMaterial = mat(spec.body);
    const neckMaterial = mat(spec.neck);
    const legMaterial = mat(spec.leg);
    const whiteMaterial = mat('#d5c8a7');
    const darkMaterial = mat('#2d2927');
    const body = new THREE.Mesh(new THREE.SphereGeometry(spec.broad ? 1.55 : 1.05, 8, 5), bodyMaterial);
    body.scale.set(spec.broad ? 1.15 : 1.3, spec.broad ? 1.02 : .9, spec.broad ? 1.45 : 1.5);
    body.position.set(0, spec.broad ? 2.05 : 1.55, 0);
    group.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(spec.broad ? .9 : .65, 7, 5), neckMaterial);
    chest.scale.set(.9, 1.35, 1);
    chest.position.set(0, spec.broad ? 2.45 : 1.95, -.64);
    group.add(chest);
    const neck = cylinder(.26 * (spec.broad ? 1.4 : 1), .38 * (spec.broad ? 1.5 : 1), spec.broad ? 1.55 : 1.15, neckMaterial, 6);
    neck.position.set(0, spec.broad ? 3.1 : 2.55, -.65);
    neck.rotation.x = -.22;
    group.add(neck);
    const head = box(spec.broad ? 1.08 : .72, spec.broad ? .78 : .58, spec.broad ? 1.35 : 1.03, neckMaterial, 0, spec.broad ? 3.95 : 3.2, -1.04);
    head.rotation.x = -.04;
    group.add(head);
    const muzzle = box(spec.broad ? .86 : .58, spec.broad ? .52 : .4, spec.broad ? .55 : .45, mat(spec.broad ? '#46372d' : '#76513a'), 0, spec.broad ? 3.77 : 3.09, -1.68);
    group.add(muzzle);
    const throat = box(spec.broad ? .7 : .42, spec.broad ? 1.25 : .8, .1, whiteMaterial, 0, spec.broad ? 3.05 : 2.55, -1.39);
    group.add(throat);
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(spec.broad ? .105 : .07, 6, 4), darkMaterial);
      eye.position.set(side * (spec.broad ? .42 : .28), spec.broad ? 4.07 : 3.32, -1.56);
      group.add(eye);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(.23, .68, 4), neckMaterial);
      ear.position.set(side * (spec.broad ? .52 : .38), spec.broad ? 4.47 : 3.62, -.82);
      ear.rotation.z = side * -.38;
      ear.rotation.x = -.25;
      group.add(ear);
    });
    const legXs = spec.broad ? [-.8, .8] : [-.55, .55];
    const legZs = spec.broad ? [-.73, .73] : [-.58, .58];
    for (const lx of legXs) for (const lz of legZs) {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 1.12, lz);
      const upper = box(spec.broad ? .3 : .18, spec.broad ? 1.35 : 1.05, spec.broad ? .3 : .2, legMaterial, 0, -.58, 0);
      legGroup.add(upper);
      const hoof = box(spec.broad ? .38 : .24, .2, spec.broad ? .5 : .3, darkMaterial, 0, -1.25, -.08);
      legGroup.add(hoof);
      group.add(legGroup);
      group.userData.legs.push(legGroup);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(.19, spec.broad ? .75 : .5, 5), whiteMaterial);
    tail.position.set(0, 1.8, 1.42);
    tail.rotation.x = Math.PI / 2;
    group.add(tail);
    if (spec.spots) {
      for (let i = 0; i < 7; i += 1) {
        const spot = new THREE.Mesh(new THREE.SphereGeometry(.1, 5, 3), whiteMaterial);
        spot.position.set((this.rng() - .5) * 1.2, 1.66 + this.rng() * .42, .7 + this.rng() * .45);
        spot.scale.z = .18;
        group.add(spot);
      }
    }
    if (spec.antler) this.addAntlers(group, spec);
    markOwner(group, group);
    this.animals.push(group);
    this.scene.add(group);
    return group;
  }

  addAntlers(group, spec) {
    const antlerMaterial = mat(spec.broad ? '#47372c' : '#715035');
    const height = spec.broad ? 1.95 : 1.35;
    const spread = spec.broad ? .98 : .7;
    [-1, 1].forEach((side) => {
      const root = vec(side * .38, spec.broad ? 4.25 : 3.45, -.88);
      const main = vec(side * spread, root.y + height, -.95);
      group.add(cylinderBetween(root, main, spec.broad ? .13 : .08, antlerMaterial, 5));
      for (let i = 0; i < (spec.broad ? 4 : 3); i += 1) {
        const p = root.clone().lerp(main, .3 + i * .19);
        const tip = p.clone().add(vec(side * (i % 2 ? .5 : -.34), .6, -.02));
        group.add(cylinderBetween(p, tip, spec.broad ? .09 : .06, antlerMaterial, 5));
      }
    });
  }

  createPlayer(name, isLocal = false) {
    const group = new THREE.Group();
    group.name = isLocal ? 'local-player' : `remote-${name}`;
    group.userData = { entityType: 'player', name, isLocal, velocity: vec(), verticalVelocity: 0, grounded: true, smoking: false, smokeTimer: 0, animTime: 0, inVehicle: null, owner: group };
    const plaidTexture = makePlaidTexture();
    const shirtMaterial = new THREE.MeshStandardMaterial({ map: plaidTexture, roughness: .94, flatShading: true });
    const skin = mat('#c99269');
    const skinLight = mat('#dca67a');
    const denim = mat('#46536d');
    const boot = mat('#785033');
    const hair = mat('#4a3027');
    const beard = mat('#5b392b');
    const capRed = mat('#a84338');
    const capWhite = mat('#d9d4bb');
    const body = box(.95, 1.18, .7, shirtMaterial, 0, 1.87, 0);
    group.add(body);
    const collar = box(.55, .15, .72, capWhite, 0, 2.45, -.03);
    group.add(collar);
    const head = box(.73, .73, .72, skin, 0, 2.86, -.01);
    group.add(head);
    const hairBack = box(.65, .43, .14, hair, 0, 3.02, .4);
    group.add(hairBack);
    const beardBlock = box(.57, .27, .12, beard, 0, 2.67, -.38);
    group.add(beardBlock);
    const nose = box(.12, .14, .16, skinLight, 0, 2.86, -.43);
    group.add(nose);
    [-1, 1].forEach((side) => group.add(box(.09, .07, .04, hair, side * .18, 3.04, -.37)));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.78, .22, .78), capWhite);
    cap.position.set(0, 3.32, 0);
    cap.rotation.z = -.03;
    cap.castShadow = true;
    group.add(cap);
    const capPanel = box(.78, .21, .4, capRed, 0, 3.33, -.16);
    group.add(capPanel);
    const brim = box(.58, .09, .36, capRed, 0, 3.2, -.45);
    brim.rotation.x = -.09;
    group.add(brim);
    const leftArm = new THREE.Group(); leftArm.name = 'left-arm'; leftArm.position.set(-.61, 2.27, 0); leftArm.rotation.z = -.05;
    leftArm.add(box(.3, .95, .32, shirtMaterial, 0, -.47, 0)); leftArm.add(box(.29, .29, .3, skin, 0, -.99, 0)); group.add(leftArm);
    const rightArm = new THREE.Group(); rightArm.name = 'right-arm'; rightArm.position.set(.61, 2.27, -.01); rightArm.rotation.z = .08;
    rightArm.add(box(.3, .95, .32, shirtMaterial, 0, -.47, 0)); rightArm.add(box(.29, .29, .3, skin, 0, -.99, 0)); group.add(rightArm);
    const leftLeg = new THREE.Group(); leftLeg.name = 'left-leg'; leftLeg.position.set(-.26, 1.28, 0); leftLeg.add(box(.38, 1.35, .4, denim, 0, -.68, 0)); leftLeg.add(box(.43, .23, .72, boot, 0, -1.42, -.14)); group.add(leftLeg);
    const rightLeg = new THREE.Group(); rightLeg.name = 'right-leg'; rightLeg.position.set(.26, 1.28, 0); rightLeg.add(box(.38, 1.35, .4, denim, 0, -.68, 0)); rightLeg.add(box(.43, .23, .72, boot, 0, -1.42, -.14)); group.add(rightLeg);
    const cigarette = new THREE.Group();
    cigarette.name = 'cigarette';
    const stick = cylinder(.025, .025, .34, capWhite, 5); stick.rotation.z = Math.PI / 2; stick.position.set(.1, 0, -.05); cigarette.add(stick);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(.045, 5, 4), mat('#f18d55', { emissive: '#ff4e2c', emissiveIntensity: 1.8 })); ember.position.set(.28, 0, -.05); cigarette.add(ember);
    cigarette.position.set(.56, 1.65, -.44); cigarette.rotation.z = -.55; cigarette.visible = false; group.add(cigarette);
    group.userData.parts = { leftArm, rightArm, leftLeg, rightLeg, cigarette };
    group.userData.weaponMount = new THREE.Group(); group.userData.weaponMount.position.set(.48, 1.7, -.42); group.add(group.userData.weaponMount);
    return group;
  }

  createWeaponModel(weapon) {
    const group = new THREE.Group();
    const metal = mat(weapon.kind === 'rpg' ? '#5e7b67' : '#3e484d', { metalness: .3, roughness: .7 });
    const wood = mat('#865a3a');
    if (weapon.kind === 'shotgun' || weapon.kind === 'rifle' || weapon.kind === 'sniper') {
      group.add(box(.16, .18, 1.15, wood, 0, 0, .22));
      group.add(cylinder(.08, .09, weapon.kind === 'sniper' ? 1.9 : 1.3, metal, 7));
      group.children[1].rotation.x = Math.PI / 2;
      group.children[1].position.z = -.75;
      group.add(box(.25, .28, .3, metal, 0, .02, -.18));
      if (weapon.kind === 'sniper') {
        group.add(cylinder(.09, .09, .65, mat('#242b2e'), 8));
        group.children[3].rotation.x = Math.PI / 2; group.children[3].position.set(0, .19, -.35);
      }
    } else if (weapon.kind === 'rpg') {
      group.add(cylinder(.19, .25, 1.7, metal, 8)); group.children[0].rotation.x = Math.PI / 2; group.children[0].position.z = -.25;
      group.add(new THREE.Mesh(new THREE.ConeGeometry(.28, .62, 6), mat('#b48d40'))); group.children[1].rotation.x = -Math.PI / 2; group.children[1].position.z = -1.35;
      group.add(box(.35, .12, .32, wood, 0, -.24, .35));
    } else {
      group.add(box(.27, .5, .27, mat('#c2453e'), 0, 0, -.08));
      group.add(box(.3, .08, .3, mat('#e3c274'), 0, .27, -.08));
      group.add(cylinder(.035, .035, .37, capWhite, 5)); group.children[2].rotation.z = .2; group.children[2].position.set(.04, .55, -.08);
      group.add(new THREE.Mesh(new THREE.TorusGeometry(.09, .025, 5, 8, Math.PI * 1.3), mat('#e7b56a'))); group.children[3].position.set(.06, .74, -.08); group.children[3].rotation.x = Math.PI / 2;
    }
    group.scale.setScalar(.75);
    group.rotation.x = -.1;
    group.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    return group;
  }

  setWeaponModel() {
    if (!this.player) return;
    const mount = this.player.userData.weaponMount;
    while (mount.children.length) mount.remove(mount.children[0]);
    mount.add(this.createWeaponModel(WEAPONS[this.currentWeapon]));
  }

  createVehicle(type, x, z, rotation = 0) {
    const group = new THREE.Group();
    group.position.set(x, .04, z);
    group.rotation.y = rotation;
    group.userData = { entityType: 'vehicle', vehicleType: type, driver: null, speed: 0, heading: rotation, wheels: [], health: 100, owner: group };
    const red = mat('#ae4937');
    const redDark = mat('#71352f');
    const black = mat('#282d2c', { roughness: .7 });
    const hub = mat('#9c9b8b', { metalness: .3 });
    if (type === 'jeep') {
      group.add(box(3.6, .75, 2.1, red, 0, 1.05, 0));
      group.add(box(2.2, .6, 2.02, red, -.45, 1.62, .12));
      group.add(box(1.45, .36, 1.9, redDark, .92, 1.37, -.02));
      group.add(box(1.55, .48, .12, mat('#8cb0b1'), .3, 1.94, -1.01));
      group.add(box(1.5, .45, .12, mat('#7fa0a4'), .3, 1.94, 1.01));
      group.add(box(.16, 1.45, .16, black, -.95, 2.08, -.83));
      group.add(box(.16, 1.45, .16, black, -.95, 2.08, .83));
      group.add(box(.16, 1.45, .16, black, .9, 2.08, -.83));
      group.add(box(.16, 1.45, .16, black, .9, 2.08, .83));
      group.add(box(2.3, .12, .13, black, -.03, 2.73, 0));
      group.add(box(.33, .42, .16, mat('#e8d8a8', { emissive: '#b78c58', emissiveIntensity: .5 }), -1.84, 1.23, -.68));
      group.add(box(.33, .42, .16, mat('#e8d8a8', { emissive: '#b78c58', emissiveIntensity: .5 }), -1.84, 1.23, .68));
      group.add(box(.2, .6, .76, black, 1.75, 1.37, 0));
      for (const xx of [-1.25, 1.25]) for (const zz of [-1.13, 1.13]) this.addWheel(group, xx, zz, .55, .42, black, hub);
    } else {
      group.add(box(2.1, .36, .65, mat('#6d9e3d'), 0, 1.08, 0));
      group.add(box(.9, .27, .57, mat('#e6e4ce'), -.22, 1.34, 0));
      group.add(box(.55, .16, .48, black, .42, 1.42, 0));
      group.add(cylinder(.05, .07, 1.45, black, 6)); group.children[group.children.length - 1].position.set(-.84, 1.6, 0); group.children[group.children.length - 1].rotation.z = -.27;
      group.add(cylinder(.04, .07, .9, black, 6)); group.children[group.children.length - 1].position.set(.75, 1.68, 0); group.children[group.children.length - 1].rotation.z = .18;
      group.add(box(.72, .08, .12, black, .77, 2.05, 0));
      group.add(box(.5, .18, .45, mat('#527b37'), -.15, 1.65, 0));
      this.addWheel(group, 0, -.8, .5, .23, black, hub, true);
      this.addWheel(group, 0, .85, .5, .23, black, hub, true);
    }
    group.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    group.userData.startPosition = group.position.clone();
    group.userData.startRotation = rotation;
    this.vehicles.push(group);
    this.scene.add(group);
    return group;
  }

  addWheel(vehicle, x, z, radius, width, tireMaterial, hubMaterial, bike = false) {
    const wheel = new THREE.Group();
    wheel.position.set(x, radius + .18, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, bike ? 10 : 10), tireMaterial);
    if (bike) tire.rotation.z = Math.PI / 2;
    else tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);
    const center = new THREE.Mesh(new THREE.CylinderGeometry(radius * .39, radius * .39, width + .02, 8), hubMaterial);
    if (bike) center.rotation.z = Math.PI / 2;
    else center.rotation.x = Math.PI / 2;
    wheel.add(center);
    vehicle.add(wheel);
    vehicle.userData.wheels.push(wheel);
  }

  bindInput() {
    window.addEventListener('keydown', (event) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
      if (!this.playing) return;
      if (event.code === 'Escape') { this.togglePause(); return; }
      if (this.paused) return;
      this.input.keys.add(event.code);
      if (event.code >= 'Digit1' && event.code <= 'Digit5') this.selectWeapon(Number(event.code.slice(-1)) - 1);
      if (event.code === 'KeyE') this.interact();
      if (event.code === 'KeyR') this.reload();
      if (event.code === 'KeyQ') this.toggleSmoking();
      if (event.code === 'Space' && this.player?.userData.grounded && !this.player.userData.inVehicle) this.jump();
    });
    window.addEventListener('keyup', (event) => this.input.keys.delete(event.code));
    this.canvas.addEventListener('mousedown', (event) => {
      if (!this.playing || this.paused) return;
      this.audio.unlock();
      if (document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
        return;
      }
      if (event.button === 0) this.shoot();
      if (event.button === 2) this.input.right = true;
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.input.left = false;
      if (event.button === 2) this.input.right = false;
    });
    window.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement !== this.canvas || !this.playing || this.paused) return;
      this.yaw -= event.movementX * .0023;
      this.pitch = clamp(this.pitch - event.movementY * .0018, -.62, .35);
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    this.canvas.addEventListener('wheel', (event) => {
      if (this.playing && !this.paused) this.selectWeapon((this.currentWeapon + (event.deltaY > 0 ? 1 : 4)) % 5);
    }, { passive: true });
  }

  resetExpedition() {
    this.projectiles.forEach((projectile) => this.scene.remove(projectile));
    this.projectiles.length = 0;
    this.effects.forEach((effect) => { if (effect.type !== 'tree') this.scene.remove(effect.object); });
    this.effects.length = 0;
    this.stumps.forEach((stump) => this.scene.remove(stump));
    this.stumps.length = 0;
    this.trees.forEach((tree) => {
      tree.userData.health = 1;
      tree.userData.broken = false;
      tree.userData.falling = false;
      tree.userData.fallProgress = 0;
      tree.position.y = 0;
      tree.rotation.z = 0;
    });
    this.animals.forEach((animal) => {
      const data = animal.userData;
      animal.position.set(data.baseX, 0, data.baseZ);
      animal.rotation.set(0, this.rng() * TAU, 0);
      data.hp = data.maxHp;
      data.state = 'idle';
      data.stateTime = 1 + this.rng() * 4;
      data.target.set(data.baseX, 0, data.baseZ);
      data.ragdoll = null;
      data.hitFlash = 0;
      animal.visible = true;
      data.legs.forEach((leg) => { leg.rotation.x = 0; });
    });
    this.vehicles.forEach((vehicle) => {
      vehicle.position.copy(vehicle.userData.startPosition);
      vehicle.rotation.y = vehicle.userData.startRotation;
      vehicle.userData.heading = vehicle.userData.startRotation;
      vehicle.userData.speed = 0;
      vehicle.userData.driver = null;
    });
    for (const remote of this.remotePlayers.values()) this.scene.remove(remote);
    this.remotePlayers.clear();
  }

  start({ room, name, isPrivate = false }) {
    this.audio.unlock();
    if (this.hasStarted) this.resetExpedition();
    this.hasStarted = true;
    this.playing = true;
    this.paused = false;
    this.room = room;
    this.player.userData.name = name || 'Ridge Runner';
    this.player.visible = true;
    this.player.position.set(0, 0, 9);
    this.player.userData.inVehicle = null;
    this.yaw = 0;
    this.pitch = -.1;
    this.stats = { kills: 0, hits: 0, distance: 0, chaos: 0, shots: 0 };
    this.objective = 0;
    this.currentWeapon = 0;
    this.ammo = WEAPONS.map((weapon) => weapon.ammo);
    this.setWeaponModel();
    this.network.connect(room, this.player.userData.name, isPrivate);
    this.callbacks.started?.({ room, name: this.player.userData.name });
    this.callbacks.ui?.(this.getUiState());
  }

  stop() {
    this.playing = false;
    this.paused = false;
    document.exitPointerLock?.();
    this.network.close();
    for (const remote of this.remotePlayers.values()) this.scene.remove(remote);
    this.remotePlayers.clear();
    this.callbacks.stopped?.();
  }

  togglePause() {
    if (!this.playing) return;
    this.paused = !this.paused;
    if (this.paused) {
      document.exitPointerLock?.();
      this.callbacks.paused?.(true, this.stats);
    } else {
      this.callbacks.paused?.(false, this.stats);
      this.clock.getDelta();
    }
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
  }

  selectWeapon(index) {
    if (index < 0 || index > 4) return;
    this.currentWeapon = index;
    this.setWeaponModel();
    this.callbacks.ui?.(this.getUiState());
    this.callbacks.feed?.(`LOADOUT <b>${String(index + 1).padStart(2, '0')}</b> // ${WEAPONS[index].name}`);
  }

  reload() {
    const weapon = WEAPONS[this.currentWeapon];
    if (this.ammo[this.currentWeapon] >= weapon.ammo) {
      this.callbacks.feed?.('ALREADY PACKED // FULL LOAD');
      return;
    }
    this.ammo[this.currentWeapon] = weapon.ammo;
    this.audio.tone(210, .18, 'square', .04, 80);
    this.callbacks.feed?.(`<b>${weapon.short}</b> RELOADED`);
    this.callbacks.ui?.(this.getUiState());
  }

  jump() {
    if (!this.player) return;
    this.player.userData.verticalVelocity = 7.3;
    this.player.userData.grounded = false;
    this.audio.jump();
  }

  interact() {
    if (!this.player) return;
    if (this.player.userData.inVehicle) {
      this.exitVehicle();
      return;
    }
    const closest = this.vehicles.reduce((result, vehicle) => {
      const distance = vehicle.position.distanceTo(this.player.position);
      return distance < result.distance ? { vehicle, distance } : result;
    }, { vehicle: null, distance: 4.2 });
    if (closest.vehicle) this.enterVehicle(closest.vehicle);
  }

  enterVehicle(vehicle) {
    if (vehicle.userData.driver && vehicle.userData.driver !== this.player) return;
    vehicle.userData.driver = this.player;
    this.player.userData.inVehicle = vehicle;
    this.player.visible = false;
    this.callbacks.feed?.(`<b>${vehicle.userData.vehicleType === 'bike' ? 'DIRT BIKE' : 'JEEP'}</b> // LET'S ROLL`);
    this.audio.pickup();
  }

  exitVehicle() {
    const vehicle = this.player.userData.inVehicle;
    if (!vehicle) return;
    vehicle.userData.driver = null;
    this.player.userData.inVehicle = null;
    this.player.visible = true;
    this.player.position.copy(vehicle.position).add(vec(2.7, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), vehicle.rotation.y));
    this.callbacks.feed?.('PARKED // BACK ON FOOT');
    this.audio.pickup();
  }

  toggleSmoking() {
    if (!this.player) return;
    this.player.userData.smoking = !this.player.userData.smoking;
    this.player.userData.parts.cigarette.visible = this.player.userData.smoking;
    this.callbacks.feed?.(this.player.userData.smoking ? 'CIGARETTE EQUIPPED // VERY RELAXED' : 'CIGARETTE STUBBED OUT');
  }

  shoot() {
    if (!this.player || this.player.userData.inVehicle || this.shotCooldown > 0) return;
    const weapon = WEAPONS[this.currentWeapon];
    if (this.ammo[this.currentWeapon] <= 0) { this.callbacks.feed?.('CLICK // <b>RELOAD</b> NEEDED'); this.audio.tone(90, .08, 'square', .05, -20); return; }
    this.ammo[this.currentWeapon] -= 1;
    this.shotCooldown = weapon.cooldown;
    this.stats.shots += 1;
    this.audio.shot(weapon.kind);
    this.createMuzzleFlash();
    if (weapon.kind === 'rpg' || weapon.kind === 'dynamite') {
      const origin = this.camera.position.clone();
      const direction = new THREE.Vector3(); this.camera.getWorldDirection(direction);
      const velocity = direction.multiplyScalar(weapon.kind === 'rpg' ? 38 : 18);
      velocity.y += weapon.kind === 'dynamite' ? 7 : 0;
      const projectile = new THREE.Mesh(
        weapon.kind === 'rpg' ? new THREE.ConeGeometry(.14, .62, 6) : new THREE.BoxGeometry(.32, .5, .32),
        weapon.kind === 'rpg' ? mat('#cc9e42') : mat('#be4640'),
      );
      projectile.castShadow = true;
      projectile.position.copy(origin).add(direction.multiplyScalar(1.3));
      if (weapon.kind === 'rpg') projectile.rotation.x = -Math.PI / 2;
      projectile.userData = { velocity, age: 0, kind: weapon.kind, owner: projectile };
      this.projectiles.push(projectile);
      this.scene.add(projectile);
      this.network.send({ type: 'event', event: { kind: 'shot', weapon: weapon.kind } });
    } else {
      for (let pellet = 0; pellet < weapon.pellets; pellet += 1) {
        const direction = new THREE.Vector3(); this.camera.getWorldDirection(direction);
        direction.x += (Math.random() - .5) * weapon.spread;
        direction.y += (Math.random() - .5) * weapon.spread;
        direction.z += (Math.random() - .5) * weapon.spread;
        direction.normalize();
        this.fireRay(this.camera.position.clone(), direction, weapon.range, weapon.damage, weapon.kind);
      }
    }
    this.callbacks.ui?.(this.getUiState());
  }

  fireRay(origin, direction, range, damage, kind) {
    const raycaster = new THREE.Raycaster(origin, direction, 0, range);
    const meshes = [];
    this.animals.forEach((animal) => { if (!animal.userData.ragdoll) animal.traverse((child) => { if (child.isMesh) meshes.push(child); }); });
    this.trees.forEach((tree) => { if (!tree.userData.broken) tree.traverse((child) => { if (child.isMesh) meshes.push(child); }); });
    this.vehicles.forEach((vehicle) => vehicle.traverse((child) => { if (child.isMesh) meshes.push(child); }));
    const hits = raycaster.intersectObjects(meshes, false);
    const end = origin.clone().add(direction.clone().multiplyScalar(hits[0]?.distance ?? range));
    this.makeTracer(origin, end, kind === 'sniper' ? '#f1d58d' : '#e8a05a');
    if (!hits.length) return;
    const hit = hits[0];
    const animal = findOwner(hit.object);
    if (animal?.userData?.entityType === 'animal') {
      this.damageAnimal(animal, damage, direction, kind);
      return;
    }
    const tree = findOwner(hit.object);
    if (tree?.userData?.entityType === 'tree') {
      this.breakTree(tree, hit.point);
      this.stats.chaos += 12;
      this.callbacks.feed?.('<b>TREE</b> // TIMBER!');
      this.audio.impact();
    }
  }

  createMuzzleFlash() {
    const flash = new THREE.PointLight('#ffd17b', 8, 7, 2);
    flash.position.copy(this.camera.position);
    this.scene.add(flash);
    this.effects.push({ type: 'light', object: flash, age: 0, duration: .055 });
  }

  makeTracer(start, end, tracerColor = '#e5ad70') {
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: tracerColor, transparent: true, opacity: .9 }));
    this.scene.add(line);
    this.effects.push({ type: 'tracer', object: line, age: 0, duration: .085 });
  }

  damageAnimal(animal, damage, direction, kind, broadcast = true) {
    const data = animal.userData;
    if (data.ragdoll) return;
    if (broadcast) this.network.send({ type: 'event', event: {
      kind: 'animal_hit', species: data.species, x: animal.position.x, z: animal.position.z,
      damage, dx: direction.x, dy: direction.y, dz: direction.z, weapon: kind,
    } });
    data.hp -= damage;
    data.hitFlash = .13;
    this.stats.hits += 1;
    if (this.objective < 1) this.objective = .33;
    const impulse = direction.clone().multiplyScalar(kind === 'sniper' ? 7 : 3.4);
    impulse.y = kind === 'shotgun' ? 5.5 : 2.5;
    if (data.hp <= 0) {
      data.ragdoll = { velocity: impulse, spin: (Math.random() - .5) * 8, age: 0 };
      data.state = 'dead';
      this.stats.kills += 1;
      this.stats.chaos += kind === 'shotgun' ? 18 : 25;
      this.objective = 1;
      this.callbacks.feed?.(`<b>${data.label}</b> DOWN // THAT WAS A LOT`);
      this.callbacks.ui?.(this.getUiState());
    } else {
      data.ragdoll = { velocity: impulse.multiplyScalar(.22), spin: (Math.random() - .5) * 2, age: 0, short: true };
      data.state = 'flee';
      data.stateTime = 3;
      this.callbacks.feed?.(`<b>${data.label}</b> HIT // IT'S MAD NOW`);
    }
  }

  breakTree(tree, point = null, broadcast = true) {
    if (!tree || tree.userData.broken) return;
    if (broadcast) this.network.send({ type: 'event', event: {
      kind: 'tree_break', x: tree.position.x, y: tree.position.y, z: tree.position.z,
    } });
    tree.userData.broken = true;
    tree.userData.falling = true;
    tree.userData.fallProgress = 0;
    tree.userData.fallAxis = Math.random() > .5 ? 1 : -1;
    tree.userData.breakPoint = point ? point.clone() : tree.position.clone();
    const stump = cylinder(.48, .6, .34, mat('#684530'), 7);
    stump.position.copy(tree.position).add(vec(0, .18, 0));
    this.stumps.push(stump);
    this.scene.add(stump);
    this.effects.push({ type: 'tree', object: tree, age: 0, duration: 1.55 });
  }

  explode(position, radius, force, source = 'DYNAMITE', broadcast = true) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.45, .12, 6, 16), new THREE.MeshBasicMaterial({ color: '#ffc267', transparent: true, opacity: .9 }));
    ring.position.copy(position); ring.rotation.x = Math.PI / 2;
    this.scene.add(ring);
    this.effects.push({ type: 'explosion', object: ring, age: 0, duration: .7, radius });
    for (let i = 0; i < 18; i += 1) {
      const particle = new THREE.Mesh(new THREE.TetrahedronGeometry(.18 + Math.random() * .22, 0), mat(choose(['#ed8648', '#f5c365', '#c84c39', '#e9dfaf']), { emissive: '#b2442f', emissiveIntensity: .3 }));
      particle.position.copy(position);
      this.scene.add(particle);
      this.effects.push({ type: 'particle', object: particle, age: 0, duration: .9 + Math.random() * .55, velocity: vec((Math.random() - .5) * force, Math.random() * force * .8, (Math.random() - .5) * force) });
    }
    for (const animal of this.animals) {
      if (animal.userData.ragdoll) continue;
      const distance = animal.position.distanceTo(position);
      if (distance < radius + 2) {
        const direction = animal.position.clone().sub(position).normalize();
        direction.y = .65;
        this.damageAnimal(animal, Math.max(30, 180 * (1 - distance / (radius + 2))), direction, 'explosive', false);
      }
    }
    for (const tree of this.trees) if (!tree.userData.broken && tree.position.distanceTo(position) < radius + 3) this.breakTree(tree, position, false);
    for (const vehicle of this.vehicles) {
      const distance = vehicle.position.distanceTo(position);
      if (distance < radius + 3) {
        vehicle.userData.speed += force * (1 - distance / (radius + 3));
        vehicle.position.y += .7;
      }
    }
    this.stats.chaos += Math.floor(force * 2);
    this.callbacks.feed?.(`<b>${source}</b> // CARTOON SCIENCE`);
    this.audio.noise(.32, .38, 700);
    this.audio.tone(55, .5, 'sawtooth', .16, 160);
    if (broadcast) this.network.send({ type: 'event', event: { kind: 'explosion', x: position.x, y: position.y, z: position.z, radius } });
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const projectile = this.projectiles[i];
      const data = projectile.userData;
      data.age += dt;
      const previous = projectile.position.clone();
      data.velocity.y -= data.kind === 'dynamite' ? 12 * dt : 1.5 * dt;
      projectile.position.addScaledVector(data.velocity, dt);
      projectile.rotation.z += dt * 7;
      const hitAnimal = this.animals.find((animal) => !animal.userData.ragdoll && animal.position.distanceTo(projectile.position) < 1.45);
      const hitTree = this.trees.find((tree) => !tree.userData.broken && tree.position.distanceTo(projectile.position) < 2.2);
      if (data.age > (data.kind === 'dynamite' ? 1.7 : 3.4) || projectile.position.y < .25 || hitAnimal || hitTree) {
        const position = projectile.position.clone();
        this.scene.remove(projectile);
        this.projectiles.splice(i, 1);
        this.explode(position, data.kind === 'rpg' ? 7.2 : 5.2, data.kind === 'rpg' ? 10 : 6, data.kind === 'rpg' ? 'RPG' : 'DYNAMITE');
      }
      if (previous.distanceTo(projectile.position) > 80) {
        this.scene.remove(projectile); this.projectiles.splice(i, 1);
      }
    }
  }

  updateAnimals(dt) {
    if (!this.player) return;
    for (const animal of this.animals) {
      const data = animal.userData;
      if (data.hitFlash > 0) data.hitFlash -= dt;
      if (data.ragdoll) {
        data.ragdoll.age += dt;
        data.ragdoll.velocity.y -= 14 * dt;
        animal.position.addScaledVector(data.ragdoll.velocity, dt);
        animal.rotation.z += data.ragdoll.spin * dt;
        animal.rotation.x += data.ragdoll.spin * .22 * dt;
        if (animal.position.y < 0) {
          animal.position.y = 0;
          data.ragdoll.velocity.multiplyScalar(.62);
          data.ragdoll.velocity.y *= -.28;
          data.ragdoll.spin *= .74;
        }
        if (data.ragdoll.short && data.ragdoll.age > .45) data.ragdoll = null;
        continue;
      }
      data.stateTime -= dt;
      const distanceToPlayer = animal.position.distanceTo(this.player.position);
      if (distanceToPlayer < (data.species === 'moose' ? 19 : 14) && !this.player.userData.inVehicle) {
        const away = animal.position.clone().sub(this.player.position).setY(0).normalize();
        data.target.copy(animal.position).add(away.multiplyScalar(18));
        data.state = 'flee'; data.stateTime = 1.8;
      }
      if (data.stateTime <= 0 || animal.position.distanceTo(data.target) < 2) {
        data.state = this.rng() > .72 ? 'walk' : 'idle';
        data.stateTime = 1.7 + this.rng() * 4;
        data.target.set(animal.position.x + (this.rng() - .5) * 24, 0, animal.position.z + (this.rng() - .5) * 24);
        data.target.x = clamp(data.target.x, -100, 100); data.target.z = clamp(data.target.z, -87, 87);
      }
      const speed = data.state === 'flee' ? SPECIES[data.species].speed * 1.45 : data.state === 'walk' ? SPECIES[data.species].speed * .32 : 0;
      const direction = data.target.clone().sub(animal.position).setY(0);
      if (speed > 0 && direction.lengthSq() > .05) {
        direction.normalize();
        animal.position.addScaledVector(direction, speed * dt);
        animal.rotation.y = lerpAngle(animal.rotation.y, Math.atan2(direction.x, direction.z), dt * 5);
        data.animTime += dt * (data.state === 'flee' ? 11 : 5);
      } else data.animTime += dt * .8;
      data.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(data.animTime + (index % 2) * Math.PI) * (speed > 0 ? .38 : .035); });
      animal.position.x = clamp(animal.position.x, -104, 104); animal.position.z = clamp(animal.position.z, -91, 91);
    }
  }

  updateTrees(dt) {
    for (const tree of this.trees) {
      if (!tree.userData.falling) continue;
      tree.userData.fallProgress += dt / 1.35;
      const progress = clamp(tree.userData.fallProgress, 0, 1);
      tree.rotation.z = tree.userData.fallAxis * Math.sin(progress * Math.PI / 2) * 1.35;
      tree.position.y = -Math.sin(progress * Math.PI) * .18;
      if (progress >= 1) tree.userData.falling = false;
    }
  }

  updateVehicles(dt) {
    for (const vehicle of this.vehicles) {
      const data = vehicle.userData;
      if (data.driver !== this.player) {
        data.speed *= Math.pow(.91, dt * 60);
        continue;
      }
      const isBike = data.vehicleType === 'bike';
      const throttle = (this.input.keys.has('KeyW') || this.input.keys.has('ArrowUp') ? 1 : 0) - (this.input.keys.has('KeyS') || this.input.keys.has('ArrowDown') ? .7 : 0);
      const steering = (this.input.keys.has('KeyD') || this.input.keys.has('ArrowRight') ? 1 : 0) - (this.input.keys.has('KeyA') || this.input.keys.has('ArrowLeft') ? 1 : 0);
      data.speed += throttle * (isBike ? 18 : 13) * dt;
      data.speed *= Math.pow(throttle ? .985 : .9, dt * 60);
      data.speed = clamp(data.speed, -5, isBike ? 23 : 19);
      data.heading += steering * dt * (data.speed >= 0 ? 1 : -1) * (isBike ? .9 : .64) * (Math.min(Math.abs(data.speed) / 8, 1.3));
      vehicle.rotation.y = data.heading;
      const forward = vec(Math.sin(data.heading), 0, Math.cos(data.heading));
      vehicle.position.addScaledVector(forward, data.speed * dt);
      vehicle.position.x = clamp(vehicle.position.x, -104, 104); vehicle.position.z = clamp(vehicle.position.z, -92, 92);
      data.wheels.forEach((wheel) => {
        wheel.rotation.x += data.speed * dt * 2.2;
        if (isBike && steering) wheel.rotation.y = steering * .25;
      });
      const hitTree = this.trees.find((tree) => !tree.userData.broken && tree.position.distanceTo(vehicle.position) < (isBike ? 1.8 : 2.4));
      if (hitTree && Math.abs(data.speed) > 5) {
        this.breakTree(hitTree, vehicle.position);
        data.speed *= -.35;
        this.stats.chaos += 18;
        this.callbacks.feed?.('<b>VEHICLE</b> // BOTANICAL COLLISION');
      }
      this.audio.engine(Math.abs(data.speed) / (isBike ? 23 : 19));
      this.vehicleCameraShake = Math.max(this.vehicleCameraShake, Math.abs(data.speed) > 13 ? .045 : 0);
    }
  }

  updatePlayer(dt) {
    if (!this.player || this.player.userData.inVehicle) return;
    const keys = this.input.keys;
    const forward = vec(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = vec(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const move = vec();
    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(forward);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(forward);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const moving = move.lengthSq() > .01;
    const speed = sprint ? 9.4 : 5.8;
    if (moving) {
      move.normalize().multiplyScalar(speed * dt);
      this.player.position.add(move);
      this.player.userData.velocity.lerp(move.divideScalar(Math.max(dt, .001)), .25);
      this.player.rotation.y = lerpAngle(this.player.rotation.y, Math.atan2(move.x, -move.z), .18);
      this.player.userData.animTime += dt * (sprint ? 12 : 8);
      this.stats.distance += move.length() / 1609;
    } else {
      this.player.userData.velocity.multiplyScalar(.8);
      this.player.userData.animTime += dt * 1.4;
    }
    this.player.position.x = clamp(this.player.position.x, -103, 103); this.player.position.z = clamp(this.player.position.z, -90, 90);
    this.player.userData.verticalVelocity -= 18 * dt;
    this.player.position.y += this.player.userData.verticalVelocity * dt;
    if (this.player.position.y <= 0) { this.player.position.y = 0; this.player.userData.verticalVelocity = 0; this.player.userData.grounded = true; }
    else this.player.userData.grounded = false;
    const parts = this.player.userData.parts;
    if (moving) {
      parts.leftLeg.rotation.x = Math.sin(this.player.userData.animTime) * .42;
      parts.rightLeg.rotation.x = Math.sin(this.player.userData.animTime + Math.PI) * .42;
      parts.leftArm.rotation.x = Math.sin(this.player.userData.animTime + Math.PI) * .22;
      parts.rightArm.rotation.x = Math.sin(this.player.userData.animTime) * .22;
    } else {
      parts.leftLeg.rotation.x = Math.sin(this.player.userData.animTime) * .025;
      parts.rightLeg.rotation.x = Math.sin(this.player.userData.animTime + 1) * .025;
      parts.leftArm.rotation.x = Math.sin(this.player.userData.animTime) * .025;
      parts.rightArm.rotation.x = Math.sin(this.player.userData.animTime + 1) * .025;
    }
    if (this.input.right) {
      parts.rightArm.rotation.z = -.45;
      parts.leftArm.rotation.z = .4;
    } else {
      parts.rightArm.rotation.z = .08;
      parts.leftArm.rotation.z = -.05;
    }
    if (this.player.userData.smoking) {
      this.player.userData.smokeTimer += dt;
      parts.rightArm.rotation.z = -.72;
      parts.rightArm.rotation.x = -.35 + Math.sin(this.player.userData.smokeTimer * 1.8) * .08;
      if (this.player.userData.smokeTimer > 2.2) { this.player.userData.smokeTimer = 0; this.spawnSmoke(); }
    }
  }

  spawnSmoke() {
    const smoke = new THREE.Mesh(new THREE.SphereGeometry(.1, 6, 4), mat('#e1e2d8', { transparent: true, opacity: .35 }));
    smoke.position.copy(this.player.position).add(vec(.25, 2.8, -.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.player.rotation.y));
    this.scene.add(smoke);
    this.effects.push({ type: 'smoke', object: smoke, age: 0, duration: 1.6, velocity: vec(.04, .45, .02) });
  }

  updateCamera(dt) {
    const vehicle = this.player?.userData.inVehicle;
    const targetObject = vehicle || this.player;
    if (!targetObject) return;
    const target = targetObject.position.clone().add(vec(0, vehicle ? (vehicle.userData.vehicleType === 'bike' ? 1.45 : 2.05) : 1.72, 0));
    const distance = vehicle ? (vehicle.userData.vehicleType === 'bike' ? 7.8 : 10.4) : (this.input.right ? 5.8 : 8.4);
    const height = vehicle ? 4.7 : (this.input.right ? 2.5 : 3.7);
    const offset = vec(0, height, distance).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const desired = target.clone().add(offset);
    if (this.vehicleCameraShake > 0) {
      desired.x += (Math.random() - .5) * this.vehicleCameraShake;
      desired.y += (Math.random() - .5) * this.vehicleCameraShake;
      this.vehicleCameraShake = Math.max(0, this.vehicleCameraShake - dt * .18);
    }
    this.camera.position.lerp(desired, 1 - Math.pow(.0008, dt));
    const lookTarget = target.clone().add(vec(Math.sin(this.yaw) * (this.input.right ? 2.5 : 1.2), this.pitch * 4.5, -Math.cos(this.yaw) * (this.input.right ? 2.5 : 1.2)));
    this.camera.lookAt(lookTarget);
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const effect = this.effects[i];
      effect.age += dt;
      const p = effect.age / effect.duration;
      if (effect.type === 'light') effect.object.intensity = Math.max(0, 8 * (1 - p));
      if (effect.type === 'tracer') effect.object.material.opacity = Math.max(0, 1 - p);
      if (effect.type === 'explosion') { effect.object.scale.setScalar(1 + p * effect.radius * .16); effect.object.material.opacity = Math.max(0, 1 - p); }
      if (effect.type === 'particle') { effect.velocity.y -= 15 * dt; effect.object.position.addScaledVector(effect.velocity, dt); effect.object.rotation.x += dt * 6; effect.object.rotation.y += dt * 4; effect.object.material.opacity = Math.max(0, 1 - p); }
      if (effect.type === 'smoke') { effect.object.position.addScaledVector(effect.velocity, dt); effect.object.scale.setScalar(1 + p * 2.2); effect.object.material.opacity = Math.max(0, .34 * (1 - p)); }
      if (effect.age >= effect.duration) {
        if (effect.type !== 'tree') {
          this.scene.remove(effect.object);
          effect.object.geometry?.dispose?.();
          effect.object.material?.dispose?.();
        }
        this.effects.splice(i, 1);
      }
    }
  }

  updateWorld(dt) {
    this.worldTime = (this.worldTime + dt / 420) % 1;
    const hour = (this.worldTime * 24 + 4) % 24;
    const daylight = clamp(Math.sin((hour - 5.5) / 14 * Math.PI), .08, 1);
    this.sun.intensity = .45 + daylight * 2.9;
    this.sun.position.set(Math.cos((hour - 7) / 24 * TAU) * 75, 25 + daylight * 75, Math.sin((hour - 7) / 24 * TAU) * 75);
    const dayColor = color('#8090b1');
    const nightColor = color('#252f52');
    const current = nightColor.clone().lerp(dayColor, daylight);
    this.scene.background.copy(current);
    this.scene.fog.color.copy(current);
    this.ambientLight.intensity = .6 + daylight * .95;
    this.clouds.forEach((cloud, index) => { cloud.position.x += dt * (.42 + (index % 3) * .12); if (cloud.position.x > 125) cloud.position.x = -125; });
  }

  updateNetwork(dt) {
    this.lastNetworkUpdate += dt;
    if (this.lastNetworkUpdate < .08) return;
    this.lastNetworkUpdate = 0;
    const vehicle = this.player?.userData.inVehicle;
    this.network.send({ type: 'state', state: {
      x: (vehicle || this.player).position.x, y: (vehicle || this.player).position.y, z: (vehicle || this.player).position.z,
      rotation: (vehicle || this.player).rotation.y, name: this.player?.userData.name, inVehicle: Boolean(vehicle), vehicleType: vehicle?.userData.vehicleType || '',
    } });
  }

  handleNetworkMessage(message) {
    if (message.type === 'welcome') {
      this.network.peerId = message.peerId || '';
      this.callbacks.feed?.(`<b>RADIO</b> // ${message.count || 1} IN THE PARTY`);
      return;
    }
    if (message.type === 'peer_state') {
      if (!message.peerId || message.peerId === this.network.peerId) return;
      let remote = this.remotePlayers.get(message.peerId);
      if (!remote) {
        remote = this.createPlayer(message.state?.name || 'Trail Buddy', false);
        remote.position.set(message.state?.x || 0, message.state?.y || 0, message.state?.z || 0);
        this.remotePlayers.set(message.peerId, remote);
        this.scene.add(remote);
        this.callbacks.feed?.(`<b>${message.state?.name || 'TRAIL BUDDY'}</b> // JOINED THE TRAIL`);
      }
      remote.position.lerp(vec(message.state?.x || 0, message.state?.y || 0, message.state?.z || 0), .35);
      remote.rotation.y = lerpAngle(remote.rotation.y, message.state?.rotation || 0, .35);
      remote.visible = !message.state?.inVehicle;
      remote.userData.parts.leftLeg.rotation.x = Math.sin(this.time * 8) * .2;
      remote.userData.parts.rightLeg.rotation.x = -Math.sin(this.time * 8) * .2;
      return;
    }
    if (message.type === 'peer_left') {
      const remote = this.remotePlayers.get(message.peerId);
      if (remote) this.scene.remove(remote);
      this.remotePlayers.delete(message.peerId);
    }
    if (message.type === 'event') {
      const event = message.event || {};
      if (event.kind === 'explosion') {
        const position = vec(Number(event.x) || 0, Number(event.y) || 0, Number(event.z) || 0);
        const radius = Number(event.radius) || 5.2;
        this.explode(position, radius, radius > 6 ? 10 : 6, radius > 6 ? 'RPG' : 'DYNAMITE', false);
      } else if (event.kind === 'tree_break') {
        const tree = this.trees.find((candidate) => candidate.position.distanceTo(vec(Number(event.x) || 0, 0, Number(event.z) || 0)) < 3.5);
        if (tree) this.breakTree(tree, null, false);
      } else if (event.kind === 'animal_hit') {
        const species = event.species;
        const animal = this.animals
          .filter((candidate) => candidate.userData.species === species && !candidate.userData.ragdoll)
          .sort((a, b) => a.position.distanceTo(vec(Number(event.x) || 0, 0, Number(event.z) || 0)) - b.position.distanceTo(vec(Number(event.x) || 0, 0, Number(event.z) || 0)))[0];
        if (animal && animal.position.distanceTo(vec(Number(event.x) || 0, 0, Number(event.z) || 0)) < 5) {
          this.damageAnimal(animal, Number(event.damage) || 20, vec(Number(event.dx) || 0, Number(event.dy) || 1, Number(event.dz) || 0), event.weapon || 'rifle', false);
        }
      }
    }
  }

  setNetworkStatus(status) {
    this.callbacks.network?.(status);
  }

  getUiState() {
    const weapon = WEAPONS[this.currentWeapon];
    const activeVehicle = this.player?.userData.inVehicle;
    const nearbyVehicle = !activeVehicle && this.player ? this.vehicles.find((vehicle) => vehicle.position.distanceTo(this.player.position) < 4.2) : null;
    return {
      room: this.room,
      weapon: this.currentWeapon,
      weaponName: weapon.name,
      ammo: this.ammo[this.currentWeapon],
      ammoMax: weapon.ammo,
      health: 100,
      stamina: 100,
      players: 1 + this.remotePlayers.size,
      kills: this.stats.kills,
      objective: this.objective,
      worldTime: this.worldTime,
      distance: this.stats.distance,
      chaos: this.stats.chaos,
      interaction: activeVehicle ? 'EXIT VEHICLE' : nearbyVehicle ? `DRIVE ${nearbyVehicle.userData.vehicleType === 'bike' ? 'DIRT BIKE' : 'JEEP'}` : '',
    };
  }

  updateUi(dt) {
    this.lastUiUpdate += dt;
    if (this.lastUiUpdate < .15) return;
    this.lastUiUpdate = 0;
    this.callbacks.ui?.(this.getUiState());
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), .05);
    this.time += dt;
    if (this.playing && !this.paused) {
      this.shotCooldown = Math.max(0, this.shotCooldown - dt);
      this.updateWorld(dt);
      this.updatePlayer(dt);
      this.updateVehicles(dt);
      this.updateAnimals(dt);
      this.updateTrees(dt);
      this.updateProjectiles(dt);
      this.updateEffects(dt);
      this.updateCamera(dt);
      this.updateNetwork(dt);
      this.updateUi(dt);
    } else if (!this.playing) {
      this.updateWorld(dt * .35);
      if (this.player) { this.player.rotation.y += dt * .05; }
    }
    this.renderer.render(this.scene, this.camera);
  }
}

function lerpAngle(a, b, t) {
  let difference = b - a;
  while (difference < -Math.PI) difference += TAU;
  while (difference > Math.PI) difference -= TAU;
  return a + difference * clamp(t, 0, 1);
}

const refs = {
  frontEnd: document.querySelector('#front-end'),
  canvas: document.querySelector('#game-canvas'),
  hud: document.querySelector('#hud'),
  pause: document.querySelector('#pause-panel'),
  playerName: document.querySelector('#player-name'),
  privateSession: document.querySelector('#private-session'),
  roomCode: document.querySelector('#room-code'),
  joinForm: document.querySelector('#join-form'),
  serverList: document.querySelector('#server-list'),
  toast: document.querySelector('#toast'),
  feed: document.querySelector('#feed'),
  loading: document.querySelector('#loading'),
  serviceStatus: document.querySelector('#service-status'),
  hudRoom: document.querySelector('#hud-room'),
  hudPlayers: document.querySelector('#hud-players'),
  weaponName: document.querySelector('#weapon-name'),
  weaponNumber: document.querySelector('#weapon-number'),
  ammoLabel: document.querySelector('#ammo-label'),
  weaponSlots: document.querySelectorAll('.weapon-slot'),
  health: document.querySelector('#health-value'),
  stamina: document.querySelector('#stamina-value'),
  healthMeter: document.querySelector('#health-meter'),
  staminaMeter: document.querySelector('#stamina-meter'),
  worldTime: document.querySelector('#world-time'),
  objectiveTitle: document.querySelector('#objective-title'),
  objectiveDetail: document.querySelector('#objective-detail'),
  objectiveBar: document.querySelector('#objective-bar'),
  interaction: document.querySelector('#interaction-hint'),
  interactionText: document.querySelector('#interaction-text'),
  pauseHits: document.querySelector('#pause-hits'),
  pauseDistance: document.querySelector('#pause-distance'),
  pauseChaos: document.querySelector('#pause-chaos'),
  soundToggle: document.querySelector('#sound-toggle'),
};

const game = new Game(refs.canvas, {
  started: ({ room }) => {
    refs.frontEnd.classList.add('hidden');
    refs.hud.classList.remove('hidden');
    refs.canvas.classList.add('playing');
    refs.loading.classList.add('hidden');
    refs.hudRoom.textContent = `${room} // FIELD SESSION`;
    showToast('TRAIL OPEN // ALL GEAR UNLOCKED');
  },
  stopped: () => {
    refs.frontEnd.classList.remove('hidden');
    refs.hud.classList.add('hidden');
    refs.pause.classList.add('hidden');
    refs.canvas.classList.remove('playing');
    refs.serviceStatus.textContent = 'FIELD OFFICE ONLINE';
  },
  paused: (paused, stats) => {
    refs.pause.classList.toggle('hidden', !paused);
    refs.pauseHits.textContent = stats.hits;
    refs.pauseDistance.textContent = stats.distance.toFixed(1);
    refs.pauseChaos.textContent = stats.chaos;
  },
  feed: (message) => addFeed(message),
  network: (status) => {
    refs.serviceStatus.textContent = status === 'online' ? 'RADIO LINK STABLE' : 'LOCAL TRAIL // RADIO SEARCHING';
    refs.hudRoom.classList.toggle('offline', status !== 'online');
  },
  ui: (state) => updateHud(state),
});

function showToast(message) {
  refs.toast.innerHTML = message;
  refs.toast.classList.add('show');
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => refs.toast.classList.remove('show'), 2600);
}

function addFeed(message) {
  const line = document.createElement('div');
  line.className = 'feed-line';
  line.innerHTML = message;
  refs.feed.appendChild(line);
  while (refs.feed.children.length > 5) refs.feed.removeChild(refs.feed.firstChild);
  window.setTimeout(() => line.remove(), 6200);
}

function updateHud(state) {
  if (!state) return;
  refs.hudRoom.textContent = `${state.room || 'OFFLINE'} // FIELD SESSION`;
  refs.hudPlayers.textContent = `${state.players} / 8`;
  refs.weaponName.textContent = state.weaponName;
  refs.weaponNumber.textContent = String(state.weapon + 1).padStart(2, '0');
  refs.ammoLabel.textContent = `${state.ammo} / ∞`;
  refs.health.textContent = Math.round(state.health);
  refs.stamina.textContent = Math.round(state.stamina);
  refs.healthMeter.style.width = `${state.health}%`;
  refs.staminaMeter.style.width = `${state.stamina}%`;
  refs.weaponSlots.forEach((slot, index) => slot.classList.toggle('active', index === state.weapon));
  refs.interaction.classList.toggle('hidden', !state.interaction);
  if (state.interaction) refs.interactionText.textContent = state.interaction;
  const hour = (state.worldTime * 24 + 4) % 24;
  const hour12 = Math.floor(hour) % 12 || 12;
  const minutes = Math.floor((hour % 1) * 60).toString().padStart(2, '0');
  refs.worldTime.textContent = `${hour12}:${minutes} ${hour >= 12 ? 'PM' : 'AM'}`;
  if (state.objective >= 1) {
    refs.objectiveTitle.textContent = 'Make a memorable entrance';
    refs.objectiveDetail.textContent = `${state.kills} animal${state.kills === 1 ? '' : 's'} down // keep wandering`;
    refs.objectiveBar.style.width = '100%';
  } else if (state.objective > 0) {
    refs.objectiveTitle.textContent = 'Commit to the bit';
    refs.objectiveDetail.textContent = 'The woods heard that one.';
    refs.objectiveBar.style.width = '33%';
  }
}

function beginSession(room, isPrivate = false) {
  const name = (refs.playerName.value || 'Ridge Runner').trim().slice(0, 18) || 'Ridge Runner';
  refs.playerName.value = name;
  refs.loading.classList.remove('hidden');
  window.setTimeout(() => game.start({ room: room.toUpperCase(), name, isPrivate }), 360);
}

function randomRoom() {
  const words = ['BLUE-RIDGE', 'PAPER-TRAIL', 'MOOSE-JUNCTION', 'CAMP-FIRE', 'MOONSHINE-RUN', 'RED-FERN'];
  return `${choose(words)}-${Math.floor(10 + Math.random() * 89)}`;
}

function renderServers(servers = []) {
  const localServers = [
    { name: 'Blue Ridge After Dark', detail: 'OPEN // ALL WELCOME', code: 'BLUE-RIDGE-07', players: 3, ping: '34 ms' },
    { name: 'Moonshine Run', detail: 'JEEPS ONLY (probably)', code: 'MOONSHINE-19', players: 1, ping: '51 ms' },
    { name: 'The Paper Trail', detail: 'CHAOS RESEARCH', code: 'PAPER-TRAIL-42', players: 6, ping: '28 ms' },
  ];
  const combined = [...servers.map((server) => ({ name: server.name || `Trail ${server.room}`, detail: server.private ? 'PRIVATE SESSION' : 'PUBLIC SESSION', code: server.room, players: server.count || 1, ping: 'LIVE' })), ...localServers];
  refs.serverList.innerHTML = '';
  combined.slice(0, 6).forEach((server) => {
    const card = document.createElement('article');
    card.className = 'server-card';
    card.innerHTML = `<div><h3>${escapeHtml(server.name)}</h3><p>${escapeHtml(server.detail)} · ${escapeHtml(server.code)}</p></div><div class="server-meta"><b>${server.players} / 8 RANGERS</b>${escapeHtml(server.ping)}</div><button class="server-join" type="button" data-room="${escapeHtml(server.code)}">JOIN TRAIL ↗</button>`;
    card.querySelector('button').addEventListener('click', () => beginSession(server.code));
    refs.serverList.appendChild(card);
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

async function refreshServers() {
  refs.serverList.innerHTML = '<div class="server-empty"><span class="loader"></span> SCANNING FOR CAMPS...</div>';
  try {
    const response = await fetch('/api/room?list=1');
    if (response.ok) {
      const payload = await response.json();
      renderServers(payload.rooms || []);
      return;
    }
  } catch { /* static preview / local dev simply uses the club board */ }
  renderServers();
}

document.querySelector('#host-button').addEventListener('click', () => beginSession(randomRoom(), refs.privateSession.checked));
document.querySelector('#quick-button').addEventListener('click', () => beginSession(`LOCAL-${Math.floor(100 + Math.random() * 899)}`));
document.querySelector('#join-toggle').addEventListener('click', () => {
  refs.joinForm.classList.toggle('hidden');
  if (!refs.joinForm.classList.contains('hidden')) refs.roomCode.focus();
});
document.querySelector('#join-button').addEventListener('click', () => {
  const code = refs.roomCode.value.trim().replace(/\s+/g, '-');
  if (!code) { showToast('TYPE A TRAIL CODE FIRST'); return; }
  beginSession(code, false);
});
refs.roomCode.addEventListener('keydown', (event) => { if (event.key === 'Enter') document.querySelector('#join-button').click(); });
document.querySelector('#refresh-servers').addEventListener('click', refreshServers);
document.querySelector('#resume-button').addEventListener('click', () => game.togglePause());
document.querySelector('#leave-button').addEventListener('click', () => game.stop());
refs.soundToggle.addEventListener('click', () => {
  const enabled = game.audio.toggle();
  refs.soundToggle.textContent = enabled ? '♫' : '×';
  showToast(enabled ? 'FIELD AUDIO ON' : 'FIELD AUDIO MUTED');
});

refreshServers();
