/* The LeadSpark assistant: model, materials, lights, face and idle motion.
   Shared by the homepage (index.html) and the auth pages (js/auth/panel.js).
   Three.js and its two addons are passed in so each page controls how they load. */
export function createRobot(THREE, { RoundedBoxGeometry, RoomEnvironment }, renderer) {
  const scene = new THREE.Scene();
  const FOV = 24;
  const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 100);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment(renderer);
  scene.environment = pmrem.fromScene(room, .04).texture;
  pmrem.dispose();

  /* ── Warm studio lights ── */
  scene.add(new THREE.HemisphereLight(0xfff1df, 0x8c8984, .55));
  const key = new THREE.DirectionalLight(0xfff6ea, 1.55);
  key.position.set(2.2, 8, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 5, bottom: -2.5, near: 1, far: 18 });
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .025;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9c4, 1.25);
  rim.position.set(-4, 4, -4.5);
  scene.add(rim);
  const warm = new THREE.DirectionalLight(0xffb98a, .35);
  warm.position.set(-5, 1.5, 3);
  scene.add(warm);

  /* ── Materials ── */
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xeeebe6, roughness: .38, clearcoat: .45, clearcoatRoughness: .3, envMapIntensity: .75 });
  const shellLight = shell.clone(); shellLight.color.set(0xf8f6f2);
  const joint = new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: .42, metalness: .45 });
  const deep = new THREE.MeshPhysicalMaterial({ color: 0x0f0f12, roughness: .22, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: .55 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a2928, roughness: .62, metalness: .12, envMapIntensity: .6 });

  /* ── Geometry helpers ── */
  function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 7, r);
  const ball = r => new THREE.SphereGeometry(r, 32, 24);
  const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 56);
  const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 10, 28);
  const torus = (r, t) => new THREE.TorusGeometry(r, t, 12, 64);
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function roundedShape(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /* ── Canvas textures ── */
  function canvasTexture(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return { ctx, tex };
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function brandGradient(ctx, cx, cy) {
    if (!ctx.createConicGradient) {
      const l = ctx.createLinearGradient(0, 0, cx * 2, cy * 2);
      l.addColorStop(0, '#ffb347'); l.addColorStop(.5, '#ff5a5f'); l.addColorStop(1, '#ff3d8b');
      return l;
    }
    const g = ctx.createConicGradient((200 - 90) * Math.PI / 180, cx, cy);
    [[0, '#ffb347'], [.18, '#ff8a3d'], [.34, '#ff5a5f'], [.5, '#ff3d8b'], [.66, '#ff5a5f'], [.82, '#ff8a3d'], [1, '#ffb347']]
      .forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }

  /* Face: 512px canvas on a 1.2 × 0.88 screen (y is pre-compensated for the aspect) */
  const FW = 1.2, FH = .88, K = FW / FH;
  const face = canvasTexture(512, 512);
  let faceKey = '';
  function drawFace(open, quote, lookX, lookY) {
    const k = [open.toFixed(2), quote.toFixed(2), lookX.toFixed(0), lookY.toFixed(0)].join();
    if (k === faceKey) return;
    faceKey = k;
    const c = face.ctx;
    c.clearRect(0, 0, 512, 512);
    c.save();
    c.scale(1, K);
    const H = 512 / K;
    rr(c, 0, 0, 512, H, 108);
    c.fillStyle = '#040405';
    c.fill();
    c.clip();
    c.shadowColor = 'rgba(255,255,255,.75)';
    c.shadowBlur = 26;
    c.fillStyle = '#fff';
    const eyes = Math.max(0, 1 - quote * 1.8);
    if (eyes > 0) {
      c.globalAlpha = eyes;
      const h = Math.max(8, 96 * open), w = 52 + (1 - open) * 14;
      for (const x of [172, 340]) {
        rr(c, x - w / 2 + lookX, H / 2 - h / 2 + lookY, w, h, Math.min(w, h) / 2);
        c.fill();
      }
    }
    const q = Math.max(0, (quote - .3) / .7);
    if (q > 0) {
      c.globalAlpha = q;
      /* two closing quote marks drawn as paths, so the shape never depends on a font */
      const cy = H / 2 - 24 + (1 - q) * 16;
      for (const x of [198, 322]) {
        c.beginPath(); c.arc(x, cy, 42, 0, Math.PI * 2); c.fill();
        c.beginPath();
        c.moveTo(x + 42, cy);
        c.bezierCurveTo(x + 44, cy + 56, x + 12, cy + 94, x - 32, cy + 108);
        c.lineTo(x - 40, cy + 88);
        c.bezierCurveTo(x - 10, cy + 76, x + 6, cy + 56, x + 6, cy + 30);
        c.closePath(); c.fill();
      }
    }
    c.restore();
    face.tex.needsUpdate = true;
  }
  drawFace(1, 0, 0, 0);

  /* Gradient ring around the face */
  const RW = 1.34, RH = 1.02;
  const ring = canvasTexture(768, Math.round(768 * RH / RW));
  {
    const c = ring.ctx, w = c.canvas.width, h = c.canvas.height;
    c.strokeStyle = brandGradient(c, w / 2, h / 2);
    c.lineWidth = 22;
    c.shadowColor = 'rgba(255,90,95,.65)';
    c.shadowBlur = 20;
    rr(c, 24, 24, w - 48, h - 48, 190);
    c.stroke();
    c.shadowBlur = 0;
    c.stroke();
    ring.tex.needsUpdate = true;
  }
  /* Brand gradient disc for the chest light */
  const disc = canvasTexture(128, 128);
  disc.ctx.fillStyle = brandGradient(disc.ctx, 64, 64);
  disc.ctx.fillRect(0, 0, 128, 128);
  disc.tex.needsUpdate = true;
  const glow = new THREE.MeshBasicMaterial({ map: disc.tex, toneMapped: false });

  const decal = map => new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false });

  /* ── Pedestal (top surface at y = 0) ── */
  const world = group(scene);
  mesh(cyl(1.14, 1.17, .2), stone, world, 0, -.1);
  mesh(cyl(1.3, 1.34, .22), stone, world, 0, -.31);
  mesh(torus(1.145, .012), deep, world, 0, -.198).rotation.x = Math.PI / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: .08 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.421;
  floor.receiveShadow = true;
  world.add(floor);

  const robot = group(world);

  /* ── Legs ── */
  for (const s of [-1, 1]) {
    const leg = group(robot, s * .3);
    mesh(rbox(.44, .08, .62, .035), joint, leg, 0, .045, .07);
    mesh(rbox(.46, .2, .64, .09), shell, leg, 0, .175, .07);
    mesh(cyl(.1, .1, .12), joint, leg, 0, .3);
    mesh(rbox(.31, .3, .33, .12), shellLight, leg, 0, .47);
    mesh(ball(.125), joint, leg, 0, .66);
    mesh(cyl(.07, .07, .34), deep, leg, 0, .66).rotation.z = Math.PI / 2;
    mesh(capsule(.12, .13), shell, leg, 0, .83);
    mesh(ball(.12), joint, leg, 0, 1.0);
  }

  /* ── Upper body (bobs) ── */
  const upper = group(robot);
  mesh(rbox(.86, .26, .52, .11), shell, upper, 0, 1.08);
  mesh(cyl(.22, .24, .16), joint, upper, 0, 1.26);
  for (let i = 0; i < 2; i++) mesh(torus(.232, .014), deep, upper, 0, 1.23 + i * .06).rotation.x = Math.PI / 2;
  mesh(rbox(1.04, .82, .72, .29), shell, upper, 0, 1.72);
  mesh(rbox(.46, .2, .06, .029), shellLight, upper, 0, 1.54, .355);
  mesh(cyl(.13, .13, .06), deep, upper, 0, 1.83, .355).rotation.x = Math.PI / 2;
  const core = new THREE.Mesh(new THREE.CircleGeometry(.062, 40), glow);
  core.position.set(0, 1.83, .388);
  upper.add(core);
  for (let i = -1; i <= 1; i++) mesh(capsule(.012, .07), joint, upper, i * .07, 1.54, .39).rotation.z = Math.PI / 2;

  /* ── Arms ── */
  const arms = [-1, 1].map(s => {
    const shoulder = group(upper, s * .6, 1.92);
    mesh(ball(.16), joint, shoulder);
    mesh(rbox(.26, .22, .36, .1), shellLight, shoulder, s * .07, .05);
    mesh(capsule(.115, .2), shell, shoulder, s * .1, -.24);
    const elbow = group(shoulder, s * .11, -.48);
    mesh(ball(.1), joint, elbow);
    mesh(cyl(.055, .055, .24), deep, elbow).rotation.z = Math.PI / 2;
    mesh(rbox(.25, .36, .27, .11), shell, elbow, 0, -.25);
    mesh(cyl(.07, .07, .09), joint, elbow, 0, -.47);
    mesh(rbox(.18, .13, .18, .06), shellLight, elbow, 0, -.57);
    for (let i = -1; i <= 1; i++) {
      mesh(capsule(.026, .09), joint, elbow, i * .055, -.675, .035).rotation.x = -.18;
    }
    mesh(capsule(.028, .07), joint, elbow, -s * .1, -.6, .08).rotation.z = -s * .5;
    return { s, shoulder, elbow };
  });

  /* ── Head ── */
  mesh(cyl(.17, .2, .24), joint, upper, 0, 2.18);
  for (let i = 0; i < 3; i++) mesh(torus(.18, .016), deep, upper, 0, 2.12 + i * .055).rotation.x = Math.PI / 2;

  const neck = group(upper, 0, 2.24);
  const head = group(neck, 0, .62);
  mesh(rbox(1.66, 1.34, 1.2, .46), shell, head);
  const screenGeo = new THREE.ExtrudeGeometry(roundedShape(1.3, .98, .34), {
    depth: .07, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 5, curveSegments: 28
  });
  mesh(screenGeo, deep, head, 0, 0, .55);

  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), decal(face.tex));
  facePlane.position.z = .655;
  facePlane.renderOrder = 1;
  head.add(facePlane);
  const ringPlane = new THREE.Mesh(new THREE.PlaneGeometry(RW, RH), decal(ring.tex));
  ringPlane.position.z = .658;
  ringPlane.renderOrder = 2;
  head.add(ringPlane);
  /* additive gloss layer: only the studio reflections are visible */
  const gloss = new THREE.Mesh(
    new THREE.ShapeGeometry(roundedShape(1.2, .88, .26), 28),
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .07, metalness: 0, envMapIntensity: .8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  gloss.position.z = .661;
  gloss.renderOrder = 3;
  head.add(gloss);

  for (const s of [-1, 1]) {
    mesh(cyl(.27, .27, .14), joint, head, s * .84, -.02).rotation.z = Math.PI / 2;
    mesh(cyl(.19, .2, .09), shellLight, head, s * .93, -.02).rotation.z = Math.PI / 2;
    mesh(torus(.105, .012), joint, head, s * .977, -.02).rotation.y = Math.PI / 2;
  }
  mesh(rbox(.46, .05, .2, .024), shellLight, head, 0, .672, -.02);

  /* Idle pose. `s` supplies yaw / tilt / nod, `ptr` the smoothed pointer (-1…1). */
  function pose(time, s, ptr) {
    const bob = Math.sin(time * 1.35);
    upper.position.y = bob * .016;
    robot.rotation.y = s.yaw + ptr.x * .11;
    neck.rotation.set(
      s.nod + ptr.y * .12 + Math.sin(time * .9) * .014,
      ptr.x * .24 + Math.sin(time * .55) * .045,
      s.tilt + Math.sin(time * .7) * .016
    );
    for (const a of arms) {
      a.shoulder.rotation.z = a.s * (.07 + Math.sin(time * 1.35 + a.s) * .018);
      a.shoulder.rotation.x = Math.sin(time * .85 + a.s * 1.6) * .035;
      a.elbow.rotation.x = -.14 + Math.sin(time * 1.1 + a.s) * .03;
    }
  }

  /* Blink every 2.5–5.5 s. Returns eye openness, 0–1. */
  let blinkAt = 2.8, blinkStart = -1;
  function blink(time) {
    if (blinkStart < 0 && time > blinkAt) blinkStart = time;
    if (blinkStart < 0) return 1;
    const k = (time - blinkStart) / .19;
    if (k < 1) return 1 - Math.sin(k * Math.PI) * .94;
    blinkStart = -1;
    blinkAt = time + 2.5 + Math.random() * 3;
    return 1;
  }

  return { scene, camera, FOV, robot, upper, neck, head, arms, drawFace, pose, blink };
}
