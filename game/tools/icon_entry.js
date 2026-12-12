// Renders the app icon / promo art from the in-game models (not shipped).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildTextures, tex } from '../src/textures.js';
import { makeBuilding, mats } from '../src/models.js';
buildTextures();
const S = 1024, c = document.getElementById('c'); c.width = c.height = S;
const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(S, S, false);
r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
const sc = new THREE.Scene();
const bg = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'varying vec2 vUv; void main(){ float d=length(vUv-vec2(0.5,0.62)); vec3 c=mix(vec3(0.16,0.38,0.95),vec3(0.02,0.04,0.12),smoothstep(0.0,0.55,d)); gl_FragColor=vec4(c,1.0);}' }));
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); cam.position.set(6.6, 6.2, 9.6); cam.lookAt(0, 1.55, 0);
{ const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); const gr = g.createRadialGradient(256, 200, 10, 256, 230, 380); gr.addColorStop(0, '#4f8cff'); gr.addColorStop(0.45, '#1b3f9e'); gr.addColorStop(1, '#060a1c'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; sc.background = tx; }
const pm = new THREE.PMREMGenerator(r); const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10), new THREE.MeshBasicMaterial({ color: 0x7fa8ff, side: THREE.BackSide }))); sc.environment = pm.fromScene(es).texture; sc.environmentIntensity = 0.6;
sc.add(new THREE.HemisphereLight(0xcfe2ff, 0x203050, 1.1));
const sun = new THREE.DirectionalLight(0xfff0dd, 3.4); sun.position.set(-4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sc.add(sun);
const rim = new THREE.DirectionalLight(0x6fb6ff, 2.5); rim.position.set(6, 3, -6); sc.add(rim);
const ground = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64).rotateX(-Math.PI / 2).translate(0, 0.01, 0), new THREE.MeshStandardMaterial({ color: 0x67c540, roughness: 0.9 })); ground.receiveShadow = true; sc.add(ground);
const rimG = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.0, 0.5, 64).translate(0, -0.25, 0), new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.9 })); sc.add(rimG);
const b = makeBuilding('barracks', 3, 0x2f7bff); b.scale.setScalar(1.15); sc.add(b);
const t = makeBuilding('tower', 1, 0xe23b3b); t.position.set(-2.1, 0, -1.2); t.scale.setScalar(0.85); sc.add(t);
const f = makeBuilding('tower', 0, 0x2f7bff); f.position.set(2.1, 0, -0.9); f.scale.setScalar(0.8); sc.add(f);
mats().window.emissiveIntensity = 1.6;
const comp = new EffectComposer(r); comp.addPass(new RenderPass(sc, cam)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(S, S), 0.5, 0.6, 0.85)); comp.addPass(new OutputPass());
comp.render(); window.__ready = true;
