/* The brand panel: the homepage robot (same model, from /js/robot.js)
   greeting people beside the form, plus the small workflow indicator. */

export function startPanel() {
  const life = new AbortController();
  startWorkflow(life.signal);
  const host = document.getElementById('bot');
  const fail = () => { host.classList.remove('live'); host.classList.add('failed'); };
  startRobot(host, fail, life.signal).catch(error => {
    console.warn('3D scene unavailable, showing static robot.', error);
    fail();
  });
  return { stop: () => life.abort() };
}

function startWorkflow(signal) {
  const steps = [...document.querySelectorAll('.workflow li')];
  if (!steps.length) return;
  let i = 0;
  const paint = () => steps.forEach((li, n) => li.classList.toggle('on', n === i));
  paint();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const timer = setInterval(() => { if (!document.hidden) { i = (i + 1) % steps.length; paint(); } }, 2200);
  signal.addEventListener('abort', () => clearInterval(timer));
}

async function startRobot(host, fail, signal) {
  if (!document.createElement('canvas').getContext('webgl2')) return fail();
  const [THREE, { RoundedBoxGeometry }, { RoomEnvironment }, { createRobot }] = await Promise.all([
    import('three'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
    import('three/addons/environments/RoomEnvironment.js'),
    import('/js/robot.js')
  ]);

  if (signal.aborted) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compact = matchMedia('(max-width: 900px)');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const { scene, camera, FOV, arms, drawFace, pose, blink } =
    createRobot(THREE, { RoundedBoxGeometry, RoomEnvironment }, renderer);
  host.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!signal.aborted) fail(); });

  /* h: visible world height · w: minimum visible width (room for the wave) · y: look-at height */
  const framing = {
    full: { h: 4.35, w: 3.15, y: 1.48, el: .45 },
    bust: { h: 2.3, w: 2.9, y: 2.3, el: .12 }
  };

  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const f = compact.matches ? framing.bust : framing.full;
    const dist = Math.max(f.h, f.w / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.position.set(0, f.y + f.el, dist);
    camera.lookAt(0, f.y, 0);
    camera.updateProjectionMatrix();
    if (reduced) draw();
  }

  /* Pointer follows; focusing a field turns the robot's attention to the form. */
  const aim = { x: 0, y: 0 }, ptr = { x: 0, y: 0 };
  let attending = false;
  if (!reduced) {
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || attending) return;
      aim.x = e.clientX / innerWidth * 2 - 1;
      aim.y = e.clientY / innerHeight * 2 - 1;
    }, { passive: true, signal });
    const view = document.getElementById('view');
    view.addEventListener('focusin', e => {
      if (!e.target.matches('input')) return;
      attending = true;
      aim.x = compact.matches ? 0 : .85;
      aim.y = compact.matches ? .6 : .2;
    });
    view.addEventListener('focusout', () => { attending = false; aim.x = aim.y = 0; });
  }

  /* One greeting wave shortly after arrival */
  const waving = arms.find(a => a.s === 1);
  const smooth = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
  function greet(time) {
    const t = time - .7;
    const lift = reduced ? 0 : smooth(t / .55) * (1 - smooth((t - 1.85) / .6));
    waving.shoulder.rotation.z += lift * 1.95;
    waving.elbow.rotation.z = lift * (.65 + Math.sin(t * 11) * .3);
  }

  const clock = new THREE.Clock();
  const stance = { yaw: .08, tilt: .09, nod: -.01 };
  let time = 0;
  function draw() {
    const dt = Math.min(clock.getDelta(), .05);
    if (!reduced) time += dt;
    const k = 1 - Math.exp(-dt * 4);
    ptr.x += (aim.x - ptr.x) * k;
    ptr.y += (aim.y - ptr.y) * k;
    pose(time, stance, ptr);
    greet(time);
    drawFace(reduced ? 1 : blink(time), 0, ptr.x * 16, ptr.y * 10);
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  compact.addEventListener('change', resize, { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.forceContextLoss();
  });
  resize();
  draw();
  if (!reduced) renderer.setAnimationLoop(draw);
  host.classList.add('live');
}
