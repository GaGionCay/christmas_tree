import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { audioEngine, videoShown } from '../services/audioEngine';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Tree, TreePos } from '../types';
import { BOTTOM_Y, TOP_Y, hullRadius, posFromPoint, radiusAt } from '../lib/layout';
import { addEnvironment, buildHanging, buildLights, buildScenery, buildTopper, dispose, skyTexture, type CardView } from './build';
import { createComposer } from './postfx';
import { lightColors, ornamentColors } from '../lib/colors';
import { typeColors } from '../lib/cardTypes';
import { silhouetteOf } from '../lib/archetypes';
import { isLixi } from '../lib/gifts';
import { watchTaps } from '../lib/tap';
import { followDrag } from '../lib/drag';
import { lowPower, reducedMotion } from '../lib/motion';
import { occasionLook } from '../lib/occasion';
import { musicThemeOf } from '../services/audioEngine';
import { buildBackdrop } from './backdrop';
import { buildCat } from './cat';
import type { CatBrain } from '../lib/cat';
import { PHONE_SPOT, SPOT } from '../lib/fetch';
import { MID, PHONE, wideStage, type Play } from '../lib/play';
import { buildToys } from './toys';
import { buildDog } from './dog';
import type { DogBrain } from '../lib/dog';
import { clearBar, homeDistance, homeFov, refitCamera } from './camera';
import { watchContext } from '../lib/webgl';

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
  /** Present while taps on the empty sky do something; in CSS pixels of the stage. */
  onSky?: (x: number, y: number) => void;
  /** Present in Build mode: cards can be dragged across the tree. */
  onDrag?: (id: string, pos: TreePos) => void;
  onLost: () => void;
  /** The cat, unless it is switched off; and a tap on it, in CSS pixels of the stage. */
  cat?: CatBrain;
  onCat?: (x: number, y: number) => void;
  /** The corgi, the same way. */
  dog?: DogBrain;
  play?: Play;
  onDog?: (x: number, y: number) => void;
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
  const under = { lixi: isLixi(tree), slots: tree.giftSlots };
  const scenery = useMemo(() => buildScenery(shape, balls, tree.decor, foliage, paint, lixi, under), [props.scope, shape, balls.join(), tree.decor, foliage, JSON.stringify(paint), lixi, JSON.stringify(under)]); // eslint-disable-line react-hooks/exhaustive-deps
  const lights = useMemo(() => buildLights(shape, bulbs), [shape, bulbs.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const hanging = useMemo(() => buildHanging(shape, tree.cards, typeColors(tree), true, tree.occasion, tree.boxes), [shape, tree.cards, tree.cardTypes, tree.occasion, tree.boxes]); // eslint-disable-line react-hooks/exhaustive-deps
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

  // Attached in an effect, not on construction: a memo may run twice (StrictMode), and a spare that had
  // attached itself would go on orbiting, deaf to being switched off while a card is dragged.
  const controls = useMemo(() => new OrbitControls(camera), [camera]);
  /** The card being dragged, if any; and the one just dropped, which the view does not turn to. */
  const dragged = useRef<string | null>(null);
  const dropped = useRef<string | null>(null);
  const abandonDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => abandonDrag.current?.(), []);
  const lastHome = useRef<number>(undefined);
  const azimuthGoal = useRef<number | null>(null);
  useEffect(() => {
    controls.connect(gl.domElement);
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
  }, [controls, gl]);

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
    azimuthGoal.current = card && card.id !== dropped.current ? card.pos.a : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.focusId]);
  // only the render that follows a drop is excused
  useEffect(() => { dropped.current = null; });

  const stillMotion = useMemo(reducedMotion, []);
  const cat = useMemo(buildCat, []);
  const dog = useMemo(() => buildDog(lowPower()), []);
  const toys = useMemo(buildToys, []);
  /** The pet under the mouse. */
  const overPet = useRef<'cat' | 'dog' | null>(null);
  useEffect(() => () => dispose(cat.group), [cat]);
  useEffect(() => () => dispose(dog.group), [dog]);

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
    const lens = camera as THREE.PerspectiveCamera;
    lens.fov = homeFov(width, height);
    const home = homeDistance(width, height);
    refitCamera(camera, TARGET, lastHome.current, home, HOME_Y);
    lastHome.current = home;
    clearBar(lens, width, height, TARGET, HOME_Y);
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
    controls.autoRotate = autoRotate && goal === null && !view.hoverId && !dragged.current;
    controls.update(delta);
    scenery.setDim(view.openMode ? 0.42 : 1);
    if (!stillMotion && !lite && !video) backdrop.update(time);
    backdrop.view?.(camera.position);
    scenery.update(time, stillMotion);
    scenery.gifts.update(props.openedGifts, view.openMode, stillMotion);
    lights.update(time, view.openMode ? 0.3 : 1);
    hanging.update(time, view);
    // the pointer has not moved, but a pet has walked off from under it
    const walkedOff = (overPet.current === 'cat' && props.cat?.state === 'orbit_tree') || (overPet.current === 'dog' && props.dog?.state === 'walk');
    if (walkedOff) { overPet.current = null; leave(); }
    // upright screens show little to either side: there the pets are smaller, and rest in the front corners
    const shaped = size.width / size.height, narrow = shaped < 0.75;
    const petSize = narrow ? 0.8 : 1;
    const width = radiusAt(shape, 0);
    // the two play together now and then, when both are there and have nothing on
    if (props.cat && props.dog) props.play?.advance(delta, props.cat, props.dog, narrow ? PHONE : shaped < 1.1 ? MID : wideStage(shaped), !stillMotion);
    if (props.cat) {
      props.cat.still = stillMotion;
      props.cat.home = narrow ? 0.58 : shaped < 1.1 ? 1 : 1.55;
      props.cat.throwTo = narrow ? PHONE_SPOT : SPOT;
      props.cat.advance(delta, props.dog?.playing);
      // after a toy, too, it goes over a dog that lies between rather than through it
      props.cat.hurdle = props.dog && !props.cat.act && (narrow || props.cat.playing) ? props.dog.angle : null;
      cat.update(props.cat, time, delta, stillMotion, width, petSize);
    }
    if (props.dog) {
      props.dog.still = stillMotion;
      props.dog.home = narrow ? -0.45 : shaped < 1.1 ? -0.95 : -1.35;
      props.dog.range = narrow ? 0.2 : 0.5;
      props.dog.throwTo = narrow ? PHONE_SPOT : SPOT;
      props.dog.holdsGround = narrow;
      props.dog.advance(delta, props.cat);
      dog.update(props.dog, time, delta, stillMotion, musicThemeOf(tree.occasion), width, petSize);
    }
    toys.update(props.dog, props.cat, camera.position, dog.mouth, width, petSize);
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
    const press = e.nativeEvent;
    // a second finger neither takes over a drag nor starts its own
    if (!id || !commit || press.button !== 0 || !press.isPrimary || abandonDrag.current) return;
    e.stopPropagation();
    controls.enabled = false;
    azimuthGoal.current = null;
    const from = tree.cards.find((c) => c.id === id)!.pos;
    const ray = new THREE.Raycaster();
    let pos: TreePos | null = null;
    abandonDrag.current = followDrag(press, {
      move: (ev) => {
        const rect = gl.domElement.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1), camera);
        let point = hull.current && ray.intersectObject(hull.current)[0]?.point;
        if (!point) {
          // off the silhouette: use where the pointer ray passes closest to the trunk
          const { origin: o, direction: d } = ray.ray;
          point = ray.ray.at(-(o.x * d.x + o.z * d.z) / (d.x * d.x + d.z * d.z), new THREE.Vector3());
        }
        pos = posFromPoint(point.x, point.y, point.z);
        dragged.current = id;
        hanging.move(id, pos);
        props.onHover(null);
      },
      drop: () => {
        dropped.current = id;
        if (pos) commit(id, pos);
      },
      cancel: () => hanging.move(id, from),
      end: () => {
        controls.enabled = true;
        dragged.current = null;
        abandonDrag.current = null;
      },
    });
  };

  const hover = (e: ThreeEvent<PointerEvent>, id: string | undefined) => {
    e.stopPropagation();
    if (dragged.current) return;
    // a finger has no hover: the tooltip would stick after the tap and stop the auto-rotation
    if (!id || e.nativeEvent.pointerType === 'touch') return;
    gl.domElement.style.cursor = 'pointer';
    const rect = gl.domElement.getBoundingClientRect();
    props.onHover({ id, x: e.nativeEvent.clientX - rect.left, y: e.nativeEvent.clientY - rect.top });
  };
  const leave = () => { gl.domElement.style.cursor = ''; props.onHover(null); };
  // while a card is held, another finger's tap opens nothing
  const isClick = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); return e.delta < 8 && !dragged.current; };

  /**
   * Tap and hover for a pet. Its bubble and tip go just above its ears, not over its face where the finger
   * was, and are kept inside the stage. Each pet stops its own events, so one tap never reaches two.
   */
  const petEvents = (id: 'cat' | 'dog', model: { above: (out: THREE.Vector3) => THREE.Vector3 }, tap?: (x: number, y: number) => void) => {
    const overHead = () => {
      const at = model.above(new THREE.Vector3()).project(camera);
      const { clientWidth: w, clientHeight: h } = gl.domElement;
      return [THREE.MathUtils.clamp(((at.x + 1) / 2) * w, 90, w - 90), Math.max(((1 - at.y) / 2) * h, 60)] as const;
    };
    return {
      onClick: (e: ThreeEvent<MouseEvent>) => {
        if (!isClick(e)) return;
        const [x, y] = overHead();
        tap?.(x, y + 30);
      },
      onPointerMove: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (e.nativeEvent.pointerType === 'touch' || dragged.current) return;
        overPet.current = id;
        gl.domElement.style.cursor = 'pointer';
        const [x, y] = overHead();
        props.onHover({ id, x, y });
      },
      onPointerOut: () => { overPet.current = null; leave(); },
    };
  };

  const bodyH = TOP_Y - BOTTOM_Y;
  return (
    <>
      <primitive object={backdrop.group} visible={!video} />
      <primitive object={scenery.group} />
      <primitive object={lights.object} />
      <primitive object={toys.group} />
      {props.cat && <primitive object={cat.group} {...petEvents('cat', cat, props.onCat)} />}
      {props.dog && <primitive object={dog.group} {...petEvents('dog', dog, props.onDog)} />}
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
      {/* invisible hull: blocks clicks on cards behind the tree, and is what a dragged card slides over */}
      <mesh
        ref={hull}
        position={[0, BOTTOM_Y + bodyH / 2, 0]}
        onClick={(e) => e.stopPropagation()}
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
      onCreated={({ gl }) => watchContext(gl.domElement, props.onLost)}
      aria-label="3D Christmas tree"
    >
      <Content {...props} />
    </Canvas>
  );
}
