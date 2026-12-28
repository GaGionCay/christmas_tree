import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { audioEngine, videoShown } from '../services/audioEngine';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Tree, TreePos } from '../types';
import { BOTTOM_Y, TOP_Y, hullRadius, posFromPoint } from '../lib/layout';
import { addEnvironment, buildHanging, buildLights, buildScenery, buildTopper, dispose, skyTexture, type CardView } from './build';
import { createComposer } from './postfx';
import { lightColors, ornamentColors } from '../lib/colors';
import { typeColors } from '../lib/cardTypes';
import { silhouetteOf } from '../lib/archetypes';
import { watchTaps } from '../lib/tap';
import { lowPower, reducedMotion } from '../lib/motion';
import { occasionLook } from '../lib/occasion';
import { buildBackdrop } from './backdrop';
import { homeDistance, refitCamera } from './camera';

export interface Hover { id: string | 'topper'; x: number; y: number }
export interface CameraCommand { type: 'in' | 'out' | 'reset'; n: number }

export interface SceneProps {
  tree: Tree;
  view: CardView;
  locked: boolean;
  autoRotate: boolean;
  command: CameraCommand | null;
  onHover: (h: Hover | null) => void;
  onCard: (id: string) => void;
  onTopper: () => void;
  openedGifts: readonly number[];
  /** Which tree of which tab is shown: another one gets boxes of its own, never a lid caught mid-swing. */
  scope: string;
  onGift: (slot: number) => void;
  onSurface?: (pos: TreePos) => void;
  /** Present while taps on the empty sky do something; in CSS pixels of the stage. */
  onSky?: (x: number, y: number) => void;
  /** Present in Build mode: cards can be dragged across the tree. */
  onDrag?: (id: string, pos: TreePos) => void;
  onLost: () => void;
}

const HOME_Y = 3.7;
const TARGET = new THREE.Vector3(0, 2.65, 0);

function cardIdOf(o: THREE.Object3D | null): string | undefined {
  for (; o; o = o.parent) if (o.userData.cardId) return o.userData.cardId as string;
}

function giftSlotOf(o: THREE.Object3D | null): number | undefined {
  for (; o; o = o.parent) if (typeof o.userData.giftSlot === 'number') return o.userData.giftSlot;
}

function Content(props: SceneProps) {
  const { tree, view, locked, autoRotate, command } = props;
  const { gl, scene, camera, size } = useThree();
  const get = useThree((s) => s.get);

  const balls = ornamentColors(tree), bulbs = lightColors(tree), foliage = tree.colors?.foliage;
  const shape = silhouetteOf(tree);
  const lixi = tree.occasion === 'tet';
  // keyed by value, so dragging a colour slider rebuilds only the part it changes
  const paint: { color?: string; ribbon?: string }[] = [];
  for (const g of tree.gifts ?? []) paint[g.slot] = { color: g.color, ribbon: g.ribbon };
  const scenery = useMemo(() => buildScenery(shape, balls, tree.decor, foliage, paint, lixi), [props.scope, shape, balls.join(), tree.decor, foliage, JSON.stringify(paint), lixi]); // eslint-disable-line react-hooks/exhaustive-deps
  const lights = useMemo(() => buildLights(shape, bulbs), [shape, bulbs.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const hanging = useMemo(() => buildHanging(shape, tree.cards, typeColors(tree), true, tree.occasion), [shape, tree.cards, tree.cardTypes, tree.occasion]); // eslint-disable-line react-hooks/exhaustive-deps
  const topper = useMemo(() => buildTopper(tree.topper, locked), [tree.topper, locked]);
  useEffect(() => () => { dispose(scenery.group); dispose(scenery.gifts.group); }, [scenery]);
  useEffect(() => () => dispose(lights.object), [lights]);
  useEffect(() => () => dispose(hanging.group), [hanging]);
  useEffect(() => () => dispose(topper), [topper]);

  useEffect(() => {
    const env = new THREE.Group();
    addEnvironment(env as unknown as THREE.Scene, tree.occasion);
    scene.add(env);
    return () => { scene.remove(env); };
  }, [scene, tree.occasion]);

  // the village or the rooftops behind the tree, hazed into the horizon
  const lite = useMemo(lowPower, []);
  const backdrop = useMemo(() => buildBackdrop(tree.occasion, lite), [tree.occasion, lite]);
  useEffect(() => () => backdrop.dispose(), [backdrop]);

  // with the video backdrop on, the canvas is left transparent so it shows through
  const video = useSyncExternalStore(audioEngine.subscribe, () => videoShown(audioEngine.getSnapshot()));
  useEffect(() => {
    if (video) return;
    const sky = skyTexture(tree.occasion);
    scene.background = sky;
    return () => { scene.background = null; sky.dispose(); };
  }, [scene, video, tree.occasion]);
  useEffect(() => {
    if (video) return;
    const { sky, scenery } = occasionLook(tree.occasion);
    scene.fog = new THREE.Fog(...(scenery.haze ?? [sky.at(-1)!, 30, 80] as const));
    return () => { scene.fog = null; };
  }, [scene, video, tree.occasion]);

  const sky = useRef(props.onSky);
  sky.current = props.onSky;
  useEffect(() => watchTaps(gl.domElement, (e) => {
    if (!sky.current) return;
    const rect = gl.domElement.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1), camera);
    // anything drawn there, or the hull around the tree, is not sky
    if (!ray.intersectObjects(scene.children, true).some((hit) => !(hit.object as THREE.Points).isPoints)) sky.current(x, y);
  }), [gl, scene, camera]);

  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const lastHome = useRef<number>(undefined);
  const azimuthGoal = useRef<number | null>(null);
  useEffect(() => {
    controls.target.copy(TARGET);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 4.5;
    controls.maxDistance = 20;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.autoRotateSpeed = 1.2;
    const cancel = () => { azimuthGoal.current = null; };
    controls.addEventListener('start', cancel);
    return () => { controls.removeEventListener('start', cancel); controls.dispose(); };
  }, [controls]);

  useEffect(() => {
    if (!command) return;
    if (command.type === 'reset') {
      azimuthGoal.current = null;
      camera.position.set(0, HOME_Y, lastHome.current ?? homeDistance(size.width, size.height));
    } else {
      const off = camera.position.clone().sub(TARGET).multiplyScalar(command.type === 'in' ? 0.8 : 1.25);
      off.setLength(THREE.MathUtils.clamp(off.length(), 4.5, 20));
      camera.position.copy(TARGET).add(off);
    }
    controls.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  // turn the tree so the card being browsed faces the viewer
  useEffect(() => {
    const card = tree.cards.find((c) => c.id === view.focusId);
    azimuthGoal.current = card ? card.pos.a : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.focusId]);

  const stillMotion = useMemo(reducedMotion, []);

  const composer = useMemo(() => createComposer(gl, scene, camera, size.width, size.height), [gl, scene, camera]);
  useEffect(() => { composer.setPixelRatio(gl.getPixelRatio()); }, [composer, gl, size]);
  useEffect(() => () => { composer.passes.forEach((p) => p.dispose()); composer.dispose(); }, [composer]);

  // R3F hears of a new stage size only after React has rendered, a frame or more behind a sliding panel.
  // Reading it here keeps canvas, bloom and camera in step with the very frame about to be drawn.
  const fitted = useRef<{ composer: typeof composer; width: number; height: number }>(undefined);
  const fit = () => {
    const box = gl.domElement.parentElement;
    const width = box?.clientWidth, height = box?.clientHeight;
    if (!width || !height) return;
    const now = get().size;
    if (now.width !== width || now.height !== height) get().setSize(width, height, now.top, now.left);
    const last = fitted.current;
    if (last?.composer === composer && last.width === width && last.height === height) return;
    fitted.current = { composer, width, height };
    composer.setSize(width, height);
    const home = homeDistance(width, height);
    refitCamera(camera, TARGET, lastHome.current, home, HOME_Y);
    lastHome.current = home;
  };

  useFrame(({ clock }, delta) => {
    fit();
    const time = clock.elapsedTime;
    const goal = azimuthGoal.current;
    if (goal !== null) {
      const off = camera.position.clone().sub(TARGET);
      const s = new THREE.Spherical().setFromVector3(off);
      const d = Math.atan2(Math.sin(goal - s.theta), Math.cos(goal - s.theta));
      s.theta += d * Math.min(1, delta * 5);
      camera.position.setFromSpherical(s).add(TARGET);
      if (Math.abs(d) < 0.01) azimuthGoal.current = null;
    }
    controls.autoRotate = autoRotate && goal === null && !view.hoverId;
    controls.update(delta);
    scenery.setDim(view.openMode ? 0.42 : 1);
    if (!stillMotion && !lite && !video) backdrop.update(time);
    backdrop.view?.(camera.position);
    scenery.update(time, stillMotion);
    scenery.gifts.update(props.openedGifts, view.openMode, stillMotion);
    lights.update(time, view.openMode ? 0.3 : 1);
    hanging.update(time, view);
    if (!locked) {
      topper.rotation.y = Math.sin(time) * 0.35;
      topper.scale.setScalar(1 + Math.sin(time * 2.5) * 0.06);
    }
    composer.render(delta);
  }, 1);

  const hull = useRef<THREE.Mesh>(null);
  const startDrag = (e: ThreeEvent<PointerEvent>) => {
    const id = cardIdOf(e.object);
    const commit = props.onDrag;
    if (!id || !commit || e.nativeEvent.button !== 0) return;
    e.stopPropagation();
    controls.enabled = false;
    const start = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    const ray = new THREE.Raycaster();
    let pos: TreePos | null = null;
    const move = (ev: PointerEvent) => {
      if (!pos && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 8) return;
      const rect = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1), camera);
      let point = hull.current && ray.intersectObject(hull.current)[0]?.point;
      if (!point) {
        // off the silhouette: use where the pointer ray passes closest to the trunk
        const { origin: o, direction: d } = ray.ray;
        point = ray.ray.at(-(o.x * d.x + o.z * d.z) / (d.x * d.x + d.z * d.z), new THREE.Vector3());
      }
      pos = posFromPoint(point.x, point.y, point.z);
      hanging.move(id, pos);
      props.onHover(null);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      controls.enabled = true;
      if (pos) commit(id, pos);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const hover = (e: ThreeEvent<PointerEvent>, id: string | undefined) => {
    e.stopPropagation();
    // a finger has no hover: the tooltip would stick after the tap and stop the auto-rotation
    if (!id || e.nativeEvent.pointerType === 'touch') return;
    gl.domElement.style.cursor = 'pointer';
    const rect = gl.domElement.getBoundingClientRect();
    props.onHover({ id, x: e.nativeEvent.clientX - rect.left, y: e.nativeEvent.clientY - rect.top });
  };
  const leave = () => { gl.domElement.style.cursor = ''; props.onHover(null); };
  const isClick = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); return e.delta < 8; };

  const bodyH = TOP_Y - BOTTOM_Y;
  return (
    <>
      <primitive object={backdrop.group} visible={!video} />
      <primitive object={scenery.group} />
      <primitive object={lights.object} />
      <primitive
        object={scenery.gifts.group}
        onClick={(e: ThreeEvent<MouseEvent>) => { const slot = giftSlotOf(e.object); if (isClick(e) && slot !== undefined) props.onGift(slot); }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => { const slot = giftSlotOf(e.object); hover(e, slot === undefined ? undefined : `gift:${slot}`); }}
        onPointerOut={leave}
      />
      <primitive
        object={hanging.group}
        onClick={(e: ThreeEvent<MouseEvent>) => { const id = cardIdOf(e.object); if (isClick(e) && id) props.onCard(id); }}
        onPointerDown={startDrag}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => hover(e, cardIdOf(e.object))}
        onPointerOut={leave}
      />
      <primitive
        object={topper}
        onClick={(e: ThreeEvent<MouseEvent>) => { if (isClick(e)) props.onTopper(); }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => hover(e, 'topper')}
        onPointerOut={leave}
      />
      {/* invisible hull: blocks clicks on cards behind the tree and receives card placement */}
      <mesh
        ref={hull}
        position={[0, BOTTOM_Y + bodyH / 2, 0]}
        onClick={(e) => { if (isClick(e)) props.onSurface?.(posFromPoint(e.point.x, e.point.y, e.point.z)); }}
        onPointerMove={(e) => e.stopPropagation()}
      >
        <cylinderGeometry args={[hullRadius(shape, 1), hullRadius(shape, 0), bodyH, 24, 1, true]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </>
  );
}

export default function TreeScene(props: SceneProps) {
  return (
    <Canvas
      // bloom at high pixel ratios is heavy for phone GPUs
      dpr={[1, matchMedia('(pointer: coarse)').matches ? 1.5 : 1.75]}
      camera={{ fov: 36, position: [0, HOME_Y, 12] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', props.onLost, { once: true })}
      aria-label="3D Christmas tree"
    >
      <Content {...props} />
    </Canvas>
  );
}
