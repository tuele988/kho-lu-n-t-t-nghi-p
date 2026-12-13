import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { bodyShape } from './body';
import { easeOf } from './garment';

// Người mẫu 3D dựng theo chiều cao / cân nặng, mặc trang phục của sản phẩm.
// Thân người và thân áo/quần là LatheGeometry (xoay mặt cắt quanh trục đứng rồi ép dẹt theo chiều sâu),
// tay chân là các khúc trụ nối giữa các khớp.

const SKIN = '#e8c4a8';
const v = (x, y, z = 0) => new THREE.Vector3(x, y, z);

const lathe = (profile, material, depth) => {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), material);
  mesh.scale.z = depth;
  return mesh;
};

// Khúc trụ từ điểm from (bán kính rFrom) tới điểm to (bán kính rTo)
const limb = (from, to, rFrom, rTo, material) => {
  const dir = new THREE.Vector3().subVectors(to, from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTo, rFrom, dir.length(), 24, 1, true), material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(v(0, 1, 0), dir.clone().normalize());
  return mesh;
};

const ball = (pos, r, material) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), material);
  mesh.position.copy(pos);
  return mesh;
};

// Vị trí các khớp tay chân (tay dáng chữ A, lệch 12° so với phương đứng)
const skeleton = (s) => {
  const angle = 0.21;
  const seg = s.armLength / 2;
  return [-1, 1].map((side) => {
    const shoulder = v(side * s.shoulderHalf, s.y.shoulder - 0.025);
    const step = v(side * Math.sin(angle) * seg, -Math.cos(angle) * seg);
    const elbow = shoulder.clone().add(step);
    const wrist = elbow.clone().add(step);
    const hip = v(side * s.r.hip * 0.5, s.y.crotch + 0.04);
    const knee = v(side * s.r.hip * 0.46, s.y.knee);
    const ankle = v(side * s.r.hip * 0.44, s.y.ankle);
    return { side, shoulder, elbow, wrist, hip, knee, ankle };
  });
};

function buildBody(s, sides, skin) {
  const g = new THREE.Group();
  const { y, r } = s;
  g.add(lathe([
    [0.001, y.crotch], [r.hip * 0.92, y.crotch + 0.01], [r.hip, y.hip], [r.waist, y.waist], [r.chest, y.chest],
    [r.chest * 0.95, y.shoulder - 0.02], [r.neck * 1.7, y.shoulder + 0.012], [r.neck, y.neck], [0.001, y.neck + 0.005],
  ], skin, s.depth));
  g.add(limb(v(0, y.shoulder), v(0, y.neck + 0.04), r.neck, r.neck * 0.95, skin));

  const head = ball(v(0, y.head), r.head, skin);
  head.scale.set(0.88, 1.12, 1);
  g.add(head);

  for (const k of sides) {
    g.add(ball(k.shoulder, r.upperArm * 1.15, skin));
    g.add(limb(k.shoulder, k.elbow, r.upperArm, r.foreArm * 1.1, skin));
    g.add(ball(k.elbow, r.foreArm * 1.1, skin));
    g.add(limb(k.elbow, k.wrist, r.foreArm * 1.1, r.foreArm * 0.8, skin));
    const hand = ball(k.wrist.clone().add(v(0, -0.045)), r.foreArm * 1.15, skin);
    hand.scale.set(0.7, 1.4, 0.9);
    g.add(hand);

    g.add(ball(k.hip, r.thigh, skin));
    g.add(limb(k.hip, k.knee, r.thigh, r.calf * 1.15, skin));
    g.add(ball(k.knee, r.calf * 1.15, skin));
    g.add(limb(k.knee, k.ankle, r.calf * 1.15, r.calf * 0.6, skin));
    const foot = new THREE.Mesh(new THREE.BoxGeometry(r.calf * 1.6, 0.05 * s.h, 0.15 * s.h), skin);
    foot.position.set(k.ankle.x, 0.025 * s.h, 0.04 * s.h);
    g.add(foot);
  }
  return g;
}

// Áo: thân áo bọc ngoài thân người, rộng thêm theo ease; tay áo ngắn tới giữa bắp tay hoặc dài tới cổ tay
function buildTop(s, sides, garment, ease, cloth) {
  const g = new THREE.Group();
  const { y, r } = s;
  const k = 1 + ease;
  const hem = garment.outer ? y.crotch - 0.03 : y.crotch + 0.03;
  g.add(lathe([
    [r.hip * k * 1.02, hem], [r.hip * k, y.hip], [r.waist * k * 1.05, y.waist], [r.chest * k, y.chest],
    [r.chest * k * 0.97, y.shoulder - 0.02], [r.neck * 1.95, y.shoulder + 0.018], [r.neck * 1.45, y.neck - 0.025],
  ], cloth, s.depth));

  const sleeve = 1.3 + ease;
  for (const kk of sides) {
    g.add(ball(kk.shoulder, r.upperArm * sleeve * 1.05, cloth));
    if (garment.sleeve === 'long') {
      g.add(limb(kk.shoulder, kk.elbow, r.upperArm * sleeve, r.foreArm * (1.45 + ease), cloth));
      g.add(ball(kk.elbow, r.foreArm * (1.45 + ease), cloth));
      const cuff = kk.elbow.clone().lerp(kk.wrist, 0.93);
      g.add(limb(kk.elbow, cuff, r.foreArm * (1.45 + ease), r.foreArm * (1.2 + ease), cloth));
    } else {
      g.add(limb(kk.shoulder, kk.shoulder.clone().lerp(kk.elbow, 0.55), r.upperArm * sleeve, r.upperArm * (1.25 + ease), cloth));
    }
  }

  if (garment.collar) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(r.neck * 1.35, r.neck * 0.28, 10, 32), cloth);
    collar.rotation.x = Math.PI / 2;
    collar.scale.y = s.depth;
    collar.position.y = y.neck - 0.02;
    g.add(collar);
  }
  if (garment.outer) {
    // Đường khoá kéo phía trước áo khoác
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.006, y.neck - 0.03 - hem, 0.004), new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.6 }));
    zip.position.set(0, (hem + y.neck - 0.03) / 2, r.chest * k * s.depth + 0.004);
    g.add(zip);
  }
  return g;
}

// Quần: phần hông từ eo xuống đáy quần, hai ống tới gối (short) hoặc mắt cá (dài)
function buildBottom(s, sides, garment, ease, cloth) {
  const g = new THREE.Group();
  const { y, r } = s;
  const k = 1 + ease;
  g.add(lathe([
    [r.waist * k * 1.03, y.waist + 0.012], [r.hip * k, y.hip], [r.hip * k * 0.97, y.crotch + 0.02], [r.hip * 0.5 * k, y.crotch - 0.01],
  ], cloth, s.depth));
  for (const kk of sides) {
    g.add(ball(kk.hip, r.thigh * (1.15 + ease), cloth));
    if (garment.length === 'short') {
      const end = kk.hip.clone().lerp(kk.knee, 0.8);
      g.add(limb(kk.hip, end, r.thigh * (1.15 + ease), r.thigh * (0.95 + ease), cloth));
    } else {
      g.add(limb(kk.hip, kk.knee, r.thigh * (1.15 + ease), r.calf * (1.45 + ease), cloth));
      g.add(ball(kk.knee, r.calf * (1.45 + ease), cloth));
      g.add(limb(kk.knee, kk.ankle.clone().add(v(0, 0.02)), r.calf * (1.45 + ease), r.calf * (1.2 + ease), cloth));
    }
  }
  return g;
}

// Chiếu ảnh sản phẩm từ phía trước lên trang phục 3D: mỗi đỉnh lấy toạ độ ảnh (u, v) theo vị trí ngang / dọc của nó
// trong khung bao trang phục. Ảnh trải phẳng của shop chụp thẳng mặt trước nên tay áo, cổ áo, nút, túi... rơi đúng chỗ.
function projectFront(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const p = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      uv[i * 2] = (p.x - box.min.x) / size.x;
      uv[i * 2 + 1] = (p.y - box.min.y) / size.y;
    }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

function buildPerson({ height, weight, gender, garment, color, diff, faceUrl, texture }) {
  const s = bodyShape({ height, weight, gender });
  const sides = skeleton(s);
  const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75 });
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  if (texture) {
    // Ảnh thật của sản phẩm (texture = ảnh đã tách nền, chỗ trống tô màu chủ đạo của chính trang phục)
    cloth.map = new THREE.CanvasTexture(texture);
    cloth.map.colorSpace = THREE.SRGBColorSpace;
    cloth.color.set('#ffffff');
  }
  const ease = Math.max(0.02, easeOf(diff));

  const person = new THREE.Group();
  person.add(buildBody(s, sides, skin));
  const clothes = garment.kind === 'bottom' ? buildBottom(s, sides, garment, ease, cloth) : buildTop(s, sides, garment, ease, cloth);
  if (texture) projectFront(clothes);
  person.add(clothes);

  // Mặt lấy từ ảnh khách tải lên (đã cắt sẵn vùng mặt)
  if (faceUrl) {
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(s.r.head * 0.8, 40),
      new THREE.MeshStandardMaterial({ map: new THREE.TextureLoader().load(faceUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; }), roughness: 0.9 }),
    );
    face.scale.y = 1.12;
    face.position.set(0, s.y.head, s.r.head * 0.98);
    person.add(face);
  }
  return { person, s };
}

const disposeTree = (root) =>
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    o.material.map?.dispose();
    o.material.dispose();
  });

export default function Mannequin3D(props) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const { height, weight, gender, garment, color, diff, faceUrl, texture } = props;

  // Khởi tạo cảnh 3D một lần
  useEffect(() => {
    const mount = mountRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f3f4f6');
    scene.add(new THREE.HemisphereLight('#ffffff', '#9ca3af', 1.4));
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(2, 4, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffffff', 0.6);
    rim.position.set(-3, 2, -2);
    scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.MeshStandardMaterial({ color: '#e5e7eb' }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const camera = new THREE.PerspectiveCamera(35, mount.clientWidth / mount.clientHeight, 0.05, 50);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 1.2;
    controls.maxDistance = 7;

    const holder = new THREE.Group();
    scene.add(holder);

    let frame;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    loop();

    const resize = new ResizeObserver(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
    });
    resize.observe(mount);

    sceneRef.current = { holder, camera, controls, framedHeight: null };
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      disposeTree(scene);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      sceneRef.current = null;
    };
  }, []);

  // Dựng lại người mẫu khi đổi số đo / size / ảnh
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !garment) return;
    ctx.holder.children.forEach(disposeTree);
    ctx.holder.clear();
    const { person, s } = buildPerson({ height, weight, gender, garment, color, diff, faceUrl, texture });
    ctx.holder.add(person);

    // Chỉ đặt lại góc nhìn khi chiều cao đổi (giữ góc xoay khách đang xem khi chỉ đổi size)
    if (ctx.framedHeight !== s.h) {
      ctx.framedHeight = s.h;
      ctx.controls.target.set(0, s.h * 0.52, 0);
      ctx.camera.position.set(s.h * 0.75, s.h * 0.68, s.h * 1.95);
      ctx.controls.update();
    }
  }, [height, weight, gender, garment, color, diff, faceUrl, texture]);

  return <div ref={mountRef} className="w-full h-full" style={{ touchAction: 'none' }} />;
}
