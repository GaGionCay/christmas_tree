import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { audioEngine, videoShown } from '../services/audioEngine';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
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
import { FAVORITE_SPOTS } from '../data/petting';
import type { Petter } from '../lib/petting';
import { makeHeart, showHearts } from './petKit';
import { HOME_VIEW, applyView, backOf, clampView, lensOf, limitsAt, panBy, zoomAt, zoomedIn, type Framing, type View } from '../lib/zoom';
import { watchZoom, type ZoomWatch } from '../lib/zoomGesture';
import { createOrbit, pickCentre } from '../lib/orbit';
import { follow, kept, petUnder } from '../lib/focus';
import { FILL, PITCH, pinchWatch, turnWatch, watchPose, type Watching } from '../lib/watch';
import { cut, letThrough } from './seeThrough';
import { lowPower, reducedMotion } from '../lib/motion';
import { occasionLook } from '../lib/occasion';
import { musicThemeOf } from '../services/audioEngine';
import { buildBackdrop } from './backdrop';
import { buildCat, catRadius } from './cat';
import type { CatBrain, CatState } from '../lib/cat';
import { PHONE_SPOT, SPOT } from '../lib/fetch';
import { MID, PHONE, wideStage, type Play } from '../lib/play';
import { buildToys } from './toys';
import { buildBowls, eatFace } from './food';
import type { Feeder } from '../lib/feeding';
import { buildFootprints } from './footprints';
import { buildDog, dogRadius } from './dog';
import type { DogBrain, DogState } from '../lib/dog';
import { clearBar, homeDistance, homeFov, refitCamera } from './camera';
import { watchContext } from '../lib/webgl';

export interface Hover { id: string | 'topper'; x: number; y: number }
export interface CameraCommand { type: 'in' | 'out' | 'reset'; n: number }

export interface SceneProps {
  tree: Tree;
  view: CardView;
  locked: boolean;
  autoRotate: boolean;
  /** The pet being watched up close, if any, and how to begin or end that. */
  watch?: 'cat' | 'dog' | null;
  onWatch?: (pet: 'cat' | 'dog' | null) => void;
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
  /** The pets' hunger and bowls. */
  feed?: { cat: Feeder<CatState>; dog: Feeder<DogState> };
  /** A pet's 🍽️ sign was tapped; only the flat view needs telling. */
  onFeed?: (pet: 'cat' | 'dog') => void;
  onDog?: (x: number, y: number) => void;
  /** The speech bubble that stays over a pet's head, wherever the view takes it. */
  follow?: { current: Partial<Record<'cat' | 'dog' | 'catAsk' | 'dogAsk' | 'catPet' | 'dogPet', HTMLElement | null>> };
  /** The pets' requests for a stroke, and the hand on them. */
  petting?: { cat: Petter<CatState>; dog: Petter<DogState> };
}

const HOME_Y = 3.7;
const TARGET = new THREE.Vector3(0, 2.65, 0);
/** How far a double tap goes in, and how long the view takes to get there or home. */
const DOUBLE_ZOOM = 2, GLIDE = 0.35;
/** How long the camera takes to a watched pet and back, in seconds. */
const APPROACH = 0.6;
/** How briskly the view goes after a pet it follows, per second. */
const FOLLOW = 10;
/** The pointer has moved this far, in pixels: it may mean something else now. */
const ELSEWHERE = 12;

/** What the last zoom was aimed at: turned about and, if a pet, followed. */
interface Anchor {
  pet?: 'cat' | 'dog';
  at: THREE.Vector3;
  /** Where the pointer was, in pixels of the canvas. */
  x: number;
  y: number;
}

/** All that decides the picture: where from, at what, and through which lens and window. */
interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  zoom: number;
  offsetY: number;
  lens: number;
  x: number;
  y: number;
}

/** The camera while a pet is watched, and on its way back. */
interface Rig {
  from: Pose;
  t: number;
  /** Null on the way back. */
  watch: (Watching & { id: 'cat' | 'dog'; centre: THREE.Vector3; tall: number; angle: number }) | null;
  /** The view to return to. */
  back: Pose & { view: View };
}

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

  // the visitor's zoom; kept through resizes and turns, and undone only by them
  const lookingAt = useRef<View>(HOME_VIEW);
  const framing = useRef<Framing>({ zoom: 1, offsetY: 0 });
  const glide = useRef<{ t: number; from: View; to: View; px: number; py: number; turn?: { at: THREE.Vector3; off: THREE.Spherical } } | null>(null);
  const anchor = useRef<Anchor | null>(null);
  /** How far two fingers or a drag have moved the picture since the last zoom. */
  const panned = useRef({ x: 0, y: 0 });
  const zooming = useRef<ZoomWatch | null>(null);
  /** The camera's distance from what it turns about, when nothing is zoomed. */
  const homeLength = () => Math.hypot(HOME_Y - TARGET.y, lastHome.current ?? 12);
  const limits = () => limitsAt(homeLength());
  /** Shows `view`: the lens for going in, the camera's distance for going out. */
  const show = (view: View) => {
    lookingAt.current = view;
    const off = camera.position.clone().sub(target);
    camera.position.copy(target).add(off.setLength(homeLength() * backOf(view)));
    const box = gl.domElement;
    applyView(camera as THREE.PerspectiveCamera, box.clientWidth || size.width, box.clientHeight || size.height, framing.current, view);
  };
  /**
   * Zooms to `z` about a point of the stage, in fractions of it. On the way out the view also drifts back
   * to looking at home, if it was turned while zoomed, with the same thing kept under the pointer.
   */
  const zoomTo = (z: number, px: number, py: number) => {
    const was = lookingAt.current, next = zoomAt(was, z, px, py, limits());
    centre.current = null;
    if (!zoomedIn(next)) anchor.current = null;
    const off = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
    const home = new THREE.Spherical().setFromVector3(new THREE.Vector3(0, HOME_Y - TARGET.y, lastHome.current ?? 12));
    const swung = Math.atan2(Math.sin(off.theta - home.theta), Math.cos(off.theta - home.theta));
    const turned = target.distanceToSquared(TARGET) > 1e-8 || Math.abs(swung) > 1e-4 || Math.abs(off.phi - home.phi) > 1e-4;
    /** How much of the way from home is left. */
    const keep = next.z >= was.z ? 1 : kept(was.z, next.z);
    if (!turned || keep === 1) return show(next);
    const lens = camera as THREE.PerspectiveCamera;
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(px * 2 - 1, 1 - py * 2), camera);
    const facing = camera.getWorldDirection(new THREE.Vector3());
    const under = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(facing, anchor.current?.at ?? target), new THREE.Vector3());
    target.lerp(TARGET, 1 - keep);
    camera.position.setFromSphericalCoords(off.radius, home.phi + (off.phi - home.phi) * keep, home.theta + swung * keep).add(target);
    camera.lookAt(target);
    show({ z: next.z, x: 0, y: 0 });
    if (!under) return show(next);
    camera.updateMatrixWorld();
    const at = under.project(lens), shown = lensOf(next);
    // the whole picture's coordinates of that point, and the window that puts it back under the pointer
    show(clampView({ z: next.z, x: (at.x + 1) / 2 - px / shown, y: (1 - at.y) / 2 - py / shown }, limits()));
  };
  /** Glides to a magnification about a point of the stage; with `home`, turns back too. */
  const glideTo = (z: number, px: number, py: number, home = false) => {
    azimuthGoal.current = null;
    orbit.stop();
    centre.current = null;
    const from = lookingAt.current;
    const turn = home ? { at: target.clone(), off: new THREE.Spherical().setFromVector3(camera.position.clone().sub(target)) } : undefined;
    glide.current = { t: 0, from, to: home ? HOME_VIEW : zoomAt(from, z, px, py, limits()), px, py, turn };
  };
  const stepGlide = (seconds: number) => {
    const g = glide.current;
    if (!g) return;
    g.t = stillMotion ? 1 : Math.min(1, g.t + seconds / GLIDE);
    const k = g.t * g.t * (3 - 2 * g.t);
    // evenly in magnification, so it neither rushes at the start nor crawls at the end
    const z = g.from.z * (g.to.z / g.from.z) ** k;
    if (g.turn) {
      const goal = new THREE.Spherical().setFromVector3(new THREE.Vector3(0, HOME_Y - TARGET.y, lastHome.current!));
      const { at, off } = g.turn;
      const s = new THREE.Spherical(goal.radius, off.phi + (goal.phi - off.phi) * k, off.theta + Math.atan2(Math.sin(goal.theta - off.theta), Math.cos(goal.theta - off.theta)) * k);
      target.lerpVectors(at, TARGET, k);
      camera.position.setFromSpherical(s).add(target);
      camera.lookAt(target);
      show({ z, x: g.from.x * (1 - k), y: g.from.y * (1 - k) });
    } else show(zoomAt(g.from, z, g.px, g.py, limits()));
    if (g.t === 1) glide.current = null;
  };

  const sky = useRef(props.onSky);
  sky.current = props.onSky;

  const orbit = useMemo(() => createOrbit(TARGET), []);
  /** What the camera looks at: home, unless the view has been turned while zoomed in. */
  const target = useRef(TARGET.clone()).current;
  /** What it turns about when zoomed; to be found again whenever the picture has been moved. */
  const centre = useRef<THREE.Vector3 | null>(null);
  /** Where on the stage the visitor last zoomed toward, in fractions of it: that is what stays put. */
  const focus = useRef({ x: 0.5, y: 0.5 });
  const aim = (x: number, y: number) => {
    // carried to the edge or past it, it is no longer what is being looked at
    focus.current = x > 0.05 && x < 0.95 && y > 0.05 && y < 0.95 ? { x, y } : { x: 0.5, y: 0.5 };
  };
  /** The card being dragged, if any; and the one just dropped, which the view does not turn to. */
  const dragged = useRef<string | null>(null);
  const dropped = useRef<string | null>(null);
  const abandonDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => abandonDrag.current?.(), []);
  const lastHome = useRef<number>(undefined);
  const azimuthGoal = useRef<number | null>(null);
  // the gestures call these through a ref, so they are always this render's
  const zoomBy = useRef({ show, zoomTo, glideTo, limits });
  zoomBy.current = { show, zoomTo, glideTo, limits };
  useEffect(() => {
    const el = gl.domElement;
    const at = (x: number, y: number) => [x / el.clientWidth, y / el.clientHeight] as const;
    /** Any gesture takes over from whatever the view was doing by itself. */
    const touched = () => { glide.current = null; azimuthGoal.current = null; };
    /** Moving the picture also ends a turn still coasting, and asks for a new centre to turn about. */
    const moving = () => { touched(); orbit.stop(); centre.current = null; leaveRef.current(); };
    const watch = watchZoom(el, {
      zoom: (factor, x, y) => {
        // watching a pet, a pinch is always toward it
        const r = rig.current;
        if (r) {
          if (r.watch) Object.assign(r.watch, pinchWatch(r.watch, factor));
          return;
        }
        moving();
        aim(...at(x, y));
        // two fingers dragging report no change of size: that is no new aim
        if (Math.abs(factor - 1) > 0.005) {
          const held = anchor.current;
          if (!held || Math.hypot(held.x - x, held.y - y) > ELSEWHERE) {
            anchor.current = aimAt.current(x, y);
            panned.current = { x: 0, y: 0 };
          }
        }
        zoomBy.current.zoomTo(lookingAt.current.z * factor, ...at(x, y));
      },
      pan: (dx, dy) => {
        // nothing can carry a watched pet off
        if (rig.current) return;
        moving();
        const { show, limits } = zoomBy.current;
        const was = lookingAt.current, [fx, fy] = at(dx, dy);
        show(panBy(was, fx, fy, limits()));
        // as a sum of where they went, so that fingers trembling in a pinch come to nothing
        panned.current.x += dx;
        panned.current.y += dy;
        if (Math.hypot(panned.current.x, panned.current.y) > ELSEWHERE * 2) anchor.current = null;
        // by as much as the picture really moved
        aim(focus.current.x + (was.x - lookingAt.current.x) * lensOf(was), focus.current.y + (was.y - lookingAt.current.y) * lensOf(was));
      },
      rotate: (dx, dy) => {
        leaveRef.current();
        const r = rig.current;
        if (r) {
          if (r.watch) Object.assign(r.watch, turnWatch(r.watch, dx, dy, el.parentElement?.closest('[data-view-holder]')?.parentElement?.clientWidth || el.clientWidth));
          return;
        }
        orbit.drag(dx, dy, el.clientHeight);
      },
      double: (x, y) => doubled.current(x, y),
      grab: () => { touched(); orbit.stop(); },
      busy: () => !!abandonDrag.current,
    });
    zooming.current = watch;
    return () => { watch.stop(); zooming.current = null; };
  }, [gl, orbit]);

  // after the gesture watcher, so that it has already judged the tap
  useEffect(() => watchTaps(gl.domElement, (e) => {
    if (!sky.current) return;
    const rect = gl.domElement.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1), camera);
    // anything drawn there, or the hull around the tree, is not sky
    if (!ray.intersectObjects(scene.children, true).some((hit) => !(hit.object as THREE.Points).isPoints)) zooming.current?.tap(() => sky.current?.(x, y));
  }), [gl, scene, camera]);

  useEffect(() => {
    if (!command) return;
    const r = rig.current;
    if (r) {
      if (command.type === 'reset') props.onWatch?.(null);
      else if (r.watch) Object.assign(r.watch, pinchWatch(r.watch, command.type === 'in' ? 1.25 : 0.8));
      return;
    }
    if (command.type === 'reset') {
      anchor.current = null;
      glideTo(1, 0.5, 0.5, true);
    } else {
      azimuthGoal.current = null;
      glide.current = null;
      orbit.stop();
      // toward what is being watched, while it is in view; failing that the middle
      camera.updateMatrixWorld();
      const seen = anchor.current?.at.clone().project(camera);
      const [px, py] = seen && Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9 ? [(seen.x + 1) / 2, (1 - seen.y) / 2] : [0.5, 0.5];
      aim(px, py);
      zoomTo(lookingAt.current.z * (command.type === 'in' ? 1.25 : 0.8), px, py);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  // turn the tree so the card being browsed faces the viewer
  useEffect(() => {
    const card = tree.cards.find((c) => c.id === view.focusId);
    azimuthGoal.current = card && card.id !== dropped.current ? card.pos.a : null;
    if (azimuthGoal.current !== null) anchor.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.focusId]);
  // only the render that follows a drop is excused
  useEffect(() => { dropped.current = null; });

  const stillMotion = useMemo(reducedMotion, []);
  const cat = useMemo(buildCat, []);
  const dog = useMemo(() => buildDog(lowPower()), []);
  const toys = useMemo(buildToys, []);
  const bowls = useMemo(buildBowls, []);
  useEffect(() => () => dispose(bowls.group), [bowls]);
  /** More hearts, for a hand that has found the spot. */
  const bliss = useMemo(() => {
    const make = () => {
      const group = new THREE.Group(), hearts = [0, 1, 2, 3, 4].map(() => makeHeart(group));
      group.traverse((o) => { o.raycast = () => {}; });
      return { group, hearts };
    };
    return { cat: make(), dog: make() };
  }, []);
  useEffect(() => () => { dispose(bliss.cat.group); dispose(bliss.dog.group); }, [bliss]);
  /** The press that may be, or is, a stroke. */
  const press = useRef<number | null>(null);
  const rubbed = useRef(false);
  // ahead of the gesture watcher: a second finger ends the stroke, and the two of them then zoom
  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      if (press.current !== null && e.pointerId !== press.current) abandonDrag.current?.();
      else rubbed.current = false;
    };
    el.addEventListener('pointerdown', down, true);
    return () => el.removeEventListener('pointerdown', down, true);
  }, [gl]);
  // another season has other lamps, and so other shaders
  useEffect(() => bowls.warm(), [bowls, tree.occasion]);
  const prints = useMemo(buildFootprints, []);
  useEffect(() => () => prints.dispose(), [prints]);
  // another theme, another ground: nothing is carried over
  useEffect(() => prints.clear(), [prints, tree.occasion]);
  /** The pet under the mouse, and where its head was when the mouse last moved over it. */
  const overPet = useRef<{ id: 'cat' | 'dog'; x: number; y: number } | null>(null);
  useEffect(() => () => dispose(cat.group), [cat]);
  useEffect(() => () => dispose(dog.group), [dog]);
  // zoomed in on a pet, the view turns about its middle
  useEffect(() => {
    for (const model of [cat, dog]) model.group.userData.centre = () => model.above(new THREE.Vector3()).multiply(new THREE.Vector3(1, 0.6, 1));
  }, [cat, dog]);

  /** The point of a pet that is watched: about the middle of it. */
  const middle = (model: typeof cat | typeof dog) => model.group.position.clone().lerp(model.above(new THREE.Vector3()), 0.45);
  /** What a pointer at (x, y), in pixels of the canvas, means. */
  const pointed = (x: number, y: number): Anchor => {
    const { clientWidth: w, clientHeight: h } = gl.domElement;
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const solid = [scenery.group, scenery.gifts.group, hanging.group, topper, bowls.group];
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera);
    const first = ray.intersectObjects(solid, true).find((hit) => !(hit.object as THREE.Points).isPoints && shown(hit.object));
    const drawn = (at: THREE.Vector3) => { const p = at.clone().project(camera); return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]; };
    const pets = ([['cat', cat], ['dog', dog]] as const).filter(([id]) => props[id]).map(([id, model]) => {
      const at = middle(model), [px, py] = drawn(at);
      const tall = Math.abs(drawn(model.group.position)[1] - drawn(model.above(new THREE.Vector3()))[1]);
      return { id, at, x: px, y: py, tall, hidden: !!first && first.distance < camera.position.distanceTo(at) - 0.9 };
    });
    const pet = petUnder(x, y, pets);
    if (pet) return { pet: pet.id, at: pets.find((p) => p.id === pet.id)!.at, x, y };
    return { at: pickCentre(camera, solid.filter((o) => o.visible), x / w, y / h), x, y };
  };
  const rig = useRef<Rig | null>(null);
  /** A double tap: on a pet, watches it; while watching, goes back, or over to the other one. */
  const double = (x: number, y: number) => {
    const { clientWidth: w, clientHeight: h } = gl.domElement;
    const hit = pointed(x, y), watched = rig.current?.watch;
    if (watched) return props.onWatch?.(hit.pet && hit.pet !== watched.id ? hit.pet : null);
    if (hit.pet && props.onWatch) return props.onWatch(hit.pet);
    const away = Math.abs(lookingAt.current.z - 1) > 0.01;
    anchor.current = away ? null : hit;
    aim(...(away ? [0.5, 0.5] as const : [x / w, y / h] as const));
    glideTo(DOUBLE_ZOOM, x / w, y / h, away);
  };

  const poseNow = (): Pose => {
    const lens = camera as THREE.PerspectiveCamera, view = lookingAt.current, watched = rig.current;
    const look = watched ? camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(watched.watch ? camera.position.distanceTo(watched.watch.centre) : camera.position.distanceTo(target))) : target.clone();
    // part way to or from a pet, the window is already some way open
    const window = lens.view?.enabled ? lens.view : null;
    return watched
      ? { pos: camera.position.clone(), look, fov: lens.fov, zoom: lens.zoom, offsetY: 0, lens: window ? window.fullWidth / window.width : 1, x: window ? window.offsetX / window.fullWidth : 0, y: window ? window.offsetY / window.fullHeight : 0 }
      : { pos: camera.position.clone(), look, fov: lens.fov, zoom: framing.current.zoom, offsetY: framing.current.offsetY, lens: lensOf(view), x: view.x, y: view.y };
  };

  const watching = props.watch ?? null;
  useEffect(() => {
    const was = rig.current;
    if (!watching) {
      if (was?.watch) rig.current = { ...was, from: poseNow(), t: 0, watch: null };
      return;
    }
    if (was?.watch?.id === watching) return;
    const model = watching === 'cat' ? cat : dog, brain = props[watching];
    if (!brain) return;
    anchor.current = null;
    glide.current = null;
    azimuthGoal.current = null;
    orbit.stop();
    // a game between the two is over: this one is to stay put
    if (props.cat && props.dog) props.play?.stop(props.cat, props.dog);
    const from = poseNow(), centre = middle(model);
    const tall = Math.max(0.75, model.above(new THREE.Vector3()).y - model.group.position.y);
    const theta = Math.atan2(camera.position.x - centre.x, camera.position.z - centre.z);
    rig.current = { from, t: 0, back: was?.back ?? { ...from, view: lookingAt.current }, watch: { id: watching, centre, tall, angle: brain.angle, theta, phi: PITCH, fill: FILL } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);

  /** The act that keeps a watched pet where it is, sitting: breathing and blinking go on. */
  const stay = useMemo(() => ({ state: 'sit' as const, angle: 0, heading: 1, lift: 0, t: 0, run: false, out: 0 }), []);
  useEffect(() => {
    if (!watching) return;
    const brain = props[watching];
    return () => { if (brain?.act === stay) brain.act = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);

  /** Nothing of these stands in the way of a watched pet. */
  const spared = useMemo(() => new Set<THREE.Object3D>(), []);
  const stepRig = (seconds: number, auto: boolean) => {
    const r = rig.current;
    if (!r) {
      cut.uCut.value = 0;
      return;
    }
    const lens = camera as THREE.PerspectiveCamera, { clientWidth: w, clientHeight: h } = gl.domElement;
    r.t = stillMotion ? 1 : Math.min(1, r.t + seconds / APPROACH);
    const k = r.t * r.t * (3 - 2 * r.t);
    let goal: Pose = r.back;
    if (r.watch) {
      const model = r.watch.id === 'cat' ? cat : dog;
      r.watch.centre.lerp(middle(model), stillMotion ? 1 : 1 - Math.exp(-seconds * FOLLOW));
      if (auto) r.watch.theta -= seconds * 0.4;
      const { position, fov } = watchPose(r.watch.centre, r.watch.tall, r.watch);
      goal = { pos: position, look: r.watch.centre, fov, zoom: 1, offsetY: 0, lens: 1, x: 0, y: 0 };
    }
    const mix = (a: number, b: number) => a + (b - a) * k;
    camera.position.lerpVectors(r.from.pos, goal.pos, k);
    camera.lookAt(r.from.look.clone().lerp(goal.look, k));
    lens.fov = mix(r.from.fov, goal.fov);
    applyView(lens, w, h, { zoom: mix(r.from.zoom, goal.zoom), offsetY: mix(r.from.offsetY, goal.offsetY) }, { z: mix(r.from.lens, goal.lens), x: mix(r.from.x, goal.x), y: mix(r.from.y, goal.y) });
    cut.uCut.value = r.watch ? k : 1 - k;
    if (r.watch) {
      spared.clear();
      for (const o of [cat.group, dog.group, toys.group, bowls.group, bliss.cat.group, bliss.dog.group, prints.mesh, backdrop.group]) spared.add(o);
      letThrough(scene, spared);
      cut.uCutNear.value = camera.position.distanceTo(r.watch.centre) - r.watch.tall * 0.45;
      const tall = r.watch.fill * 1.25;
      cut.uCutAt.value.set(0, 0);
      cut.uCutSize.value.set(Math.min(1.1, tall * (h / w) * 1.1), tall);
    } else if (r.t === 1) {
      rig.current = null;
      target.copy(r.back.look);
      camera.position.copy(r.back.pos);
      lookingAt.current = r.back.view;
      // the lens and framing are worked out again for the stage as it is now
      fitted.current = undefined;
    }
  };
  const aimAt = useRef(pointed);
  aimAt.current = pointed;
  const doubled = useRef(double);
  doubled.current = double;

  const composer = useMemo(() => createComposer(gl, scene, camera, size.width, size.height), [gl, scene, camera]);
  useEffect(() => { composer.setPixelRatio(gl.getPixelRatio()); }, [composer, gl, size]);
  useEffect(() => () => { composer.passes.forEach((p) => p.dispose()); composer.dispose(); }, [composer]);

  // R3F hears of a new stage size only after React has rendered, a frame or more behind a sliding panel.
  // Reading it here keeps canvas, bloom and camera in step with the very frame about to be drawn.
  /** How much of the canvas shows: it may be wider than its stage, which cuts it off evenly at both sides. */
  const seenWidth = () => gl.domElement.closest('[data-view-holder]')?.parentElement?.clientWidth || gl.domElement.clientWidth;
  const fitted = useRef<{ composer: typeof composer; width: number; height: number; framed: number }>(undefined);
  const fit = () => {
    const box = gl.domElement.parentElement;
    const width = box?.clientWidth, height = box?.clientHeight;
    if (!width || !height) return;
    const now = get().size;
    if (now.width !== width || now.height !== height) get().setSize(width, height, now.top, now.left);
    // the picture is composed for what shows; anything wider than it is tall by 1.1 is composed alike
    const framed = Math.min(seenWidth() || width, Math.round(height * 1.1));
    const last = fitted.current;
    const resized = last?.composer !== composer || last.width !== width || last.height !== height;
    if (!resized && last.framed === framed) return;
    fitted.current = { composer, width, height, framed };
    if (resized) composer.setSize(width, height);
    const lens = camera as THREE.PerspectiveCamera;
    lens.fov = homeFov(framed, height);
    const home = homeDistance(framed, height);
    refitCamera(camera, target, lastHome.current, home, HOME_Y);
    camera.lookAt(target);
    centre.current = null;
    lastHome.current = home;
    clearBar(lens, width, height, TARGET, HOME_Y, framed);
    framing.current = { zoom: lens.zoom, offsetY: lens.view?.enabled ? lens.view.offsetY : 0 };
    show(zoomAt(lookingAt.current, lookingAt.current.z, 0.5, 0.5, limits()));
  };

  useFrame(({ clock }, delta) => {
    fit();
    stepGlide(delta);
    const time = clock.elapsedTime;
    const goal = azimuthGoal.current;
    if (goal !== null) {
      // turning to a card is turning about the tree
      const back = TARGET.clone().sub(target).multiplyScalar(Math.min(1, delta * 5));
      target.add(back);
      camera.position.add(back);
      const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
      const d = Math.atan2(Math.sin(goal - s.theta), Math.cos(goal - s.theta));
      s.theta += d * Math.min(1, delta * 5);
      camera.position.setFromSpherical(s).add(target);
      if (Math.abs(d) < 0.01) azimuthGoal.current = null;
    }
    const spins = autoRotate && goal === null && !view.hoverId && !dragged.current && !zooming.current?.active;
    // a pet that was zoomed in on is gone after, gently
    const watched = rig.current ? null : anchor.current;
    if (watched?.pet && props[watched.pet] && zoomedIn(lookingAt.current)) {
      const next = watched.at.clone().lerp(middle(watched.pet === 'cat' ? cat : dog), stillMotion ? 1 : 1 - Math.exp(-delta * FOLLOW));
      follow(camera.position, target, watched.at, next);
      watched.at.copy(next);
    }
    if (!glide.current && !rig.current) {
      let about: THREE.Vector3 | null = null;
      if (zoomedIn(lookingAt.current) && (spins || orbit.moving)) {
        camera.lookAt(target);
        about = anchor.current?.at ?? (centre.current ??= pickCentre(camera, [scenery.group, scenery.gifts.group, hanging.group, topper, ...(props.cat ? [cat.group] : []), ...(props.dog ? [dog.group] : [])], focus.current.x, focus.current.y));
      }
      orbit.step(camera.position, target, about, spins ? Math.min(delta, 0.25) : 0);
    }
    if (!rig.current) camera.lookAt(target);
    scenery.setDim(view.openMode ? 0.42 : 1);
    if (!stillMotion && !lite && !video) backdrop.update(time);
    backdrop.view?.(camera.position);
    scenery.update(time, stillMotion);
    scenery.gifts.update(props.openedGifts, view.openMode, stillMotion);
    lights.update(time, view.openMode ? 0.3 : 1);
    hanging.update(time, view);
    // the pointer has not moved, but a pet has walked off from under it
    const over = overPet.current;
    // the cat's name goes with it, so it is let go only once it is well away
    const walkedOff = (over?.id === 'cat' && props.cat?.state === 'orbit_tree' && Math.hypot(...overHead(cat).map((v, i) => v - [over.x, over.y][i])) > 60)
      || (over?.id === 'dog' && props.dog?.state === 'walk');
    if (walkedOff) { overPet.current = null; leave(); }
    // upright screens show little to either side: there the pets are smaller, and rest in the front corners
    const shaped = (seenWidth() || size.width) / size.height, narrow = shaped < 0.75;
    const petSize = narrow ? 0.8 : 1;
    const width = radiusAt(shape, 0);
    // the two play together now and then, when both are there and have nothing on
    // a meal, or a request for one, comes before any game
    const feed = props.feed;
    const hands = props.petting;
    const held = rig.current?.watch;
    const wanted = !!held || (!!feed && [feed.cat, feed.dog].some((f) => f.asking || f.bowl)) || (!!hands && [hands.cat, hands.dog].some((p) => p.asking || p.busy));
    /** The way from a pet to whoever is looking. */
    const toViewer = (at: THREE.Vector3) => Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
    if (props.cat && props.dog) props.play?.advance(delta, props.cat, props.dog, narrow ? PHONE : shaped < 1.1 ? MID : wideStage(shaped), !stillMotion && !wanted);
    // it sits where it is, unless a meal, a hand or a toy has it doing something else
    const pinned = held && props[held.id];
    if (pinned && !pinned.act) {
      stay.angle = held.angle;
      pinned.act = stay;
    }
    if (props.cat) {
      props.cat.still = stillMotion;
      props.cat.home = held?.id === 'cat' ? held.angle : narrow ? 0.58 : shaped < 1.1 ? 1 : 1.55;
      props.cat.throwTo = narrow ? PHONE_SPOT : SPOT;
      feed?.cat.advance(delta, props.cat, { face: eatFace('cat', shaped >= 1.1), still: stillMotion });
      hands?.cat.advance(delta, props.cat, { eating: !!feed?.cat.bowl, hungry: !!feed?.cat.asking, face: toViewer(cat.group.position) - 0.2, still: stillMotion });
      // no lap while the other has its bowl out, or a hand on it
      props.cat.advance(delta, props.dog?.playing || !!feed?.dog.bowl || !!hands?.dog.busy);
      // after a toy, too, it goes over a dog that lies between rather than through it
      const passing = feed?.cat.stage === 'coming' || (!props.cat.act && (narrow || props.cat.playing || !!feed?.dog.bowl || !!hands?.dog.busy));
      props.cat.hurdle = props.dog && passing ? props.dog.angle : null;
      cat.update(props.cat, time, delta, stillMotion, width, petSize);
    }
    if (props.dog) {
      props.dog.still = stillMotion;
      props.dog.home = held?.id === 'dog' ? held.angle : narrow ? -0.45 : shaped < 1.1 ? -0.95 : -1.35;
      props.dog.range = narrow ? 0.2 : 0.5;
      props.dog.throwTo = narrow ? PHONE_SPOT : SPOT;
      props.dog.holdsGround = narrow;
      feed?.dog.advance(delta, props.dog, { face: eatFace('dog', shaped >= 1.1), still: stillMotion });
      // side on, so that the belly and the kicking legs are seen
      hands?.dog.advance(delta, props.dog, { eating: !!feed?.dog.bowl, hungry: !!feed?.dog.asking, face: toViewer(dog.group.position) + 1.15, still: stillMotion });
      props.dog.advance(delta, props.cat);
      dog.update(props.dog, time, delta, stillMotion, musicThemeOf(tree.occasion), width, petSize);
    }
    for (const [id, model] of [['cat', cat], ['dog', dog]] as const) {
      const { group, hearts } = bliss[id];
      group.position.copy(model.group.position);
      group.scale.copy(model.group.scale);
      showHearts(hearts, !!props[id] && !!hands?.[id].blissful, stillMotion ? 0 : time * 1.7, toViewer(model.group.position) + 0.5, id === 'cat' ? 1.1 : 0.7);
    }
    toys.update(props.dog, props.cat, camera.position, dog.mouth, width, petSize);
    bowls.update('cat', props.cat && feed?.cat, props.cat?.home ?? 0, props.cat ? catRadius(props.cat.home, width) : 0, petSize, shaped >= 1.1);
    bowls.update('dog', props.dog && feed?.dog, props.dog?.home ?? 0, props.dog ? dogRadius(props.dog.home, width) : 0, petSize, shaped >= 1.1);
    bowls.warmUp();
    // only Noel lies under snow, and only where it is drawn: a video backdrop has none
    prints.update(delta, !tree.occasion && !video && !stillMotion, [props.cat && cat, props.dog && dog], petSize);
    if (!locked) {
      topper.rotation.y = Math.sin(time) * 0.35;
      topper.scale.setScalar(1 + Math.sin(time * 2.5) * 0.06);
    }
    stepRig(delta, autoRotate);
    for (const key of ['cat', 'dog', 'catAsk', 'dogAsk', 'catPet', 'dogPet'] as const) {
      const bubble = props.follow?.current[key];
      const who = key.startsWith('cat') ? 'cat' : 'dog';
      if (!bubble) continue;
      camera.updateMatrixWorld();
      const model = who === 'cat' ? cat : dog, [x, y] = overHead(model);
      // a pet the view has left behind takes its bubble with it, not pinned to the edge
      const head = model.above(new THREE.Vector3()).project(camera);
      bubble.style.visibility = Math.abs(head.x) > 1.05 || Math.abs(head.y) > 1.15 ? 'hidden' : '';
      bubble.style.left = `${x}px`;
      bubble.style.top = `${y - 10}px`;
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
    orbit.stop();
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
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  // while a card is held, another finger's tap opens nothing
  // a rub that ends where it began is no tap
  const isClick = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); return e.delta < 8 && !dragged.current && !rubbed.current; };
  /** Once it is sure not to be the first half of a double tap. */
  const tapped = (run: () => void) => zooming.current?.tap(run);
  /** Just above a pet's ears, in pixels of the stage and kept inside it. */
  const overHead = (model: { above: (out: THREE.Vector3) => THREE.Vector3 }) => {
    const at = model.above(new THREE.Vector3()).project(camera);
    const { clientWidth: w, clientHeight: h } = gl.domElement;
    const cut = Math.max(0, (w - (seenWidth() || w)) / 2);
    return [THREE.MathUtils.clamp(((at.x + 1) / 2) * w, cut + 90, w - cut - 90), THREE.MathUtils.clamp(((1 - at.y) / 2) * h, 60, h)] as const;
  };

  /**
   * A pet's tap box is roomier than the pet. Where only the box is under the pointer and a card or a gift
   * shows behind it, the tap is meant for that.
   */
  const onlyTheBox = (e: ThreeEvent<MouseEvent | PointerEvent>) => {
    const isBox = (o: THREE.Object3D) => o.name.endsWith('-hit');
    if (!isBox(e.object)) return false;
    const touched = (o: THREE.Object3D | null): boolean => !!o && (o === e.eventObject || touched(o.parent));
    if (e.intersections.some((i) => !isBox(i.object) && touched(i.object))) return false;
    for (const { object } of e.intersections) {
      if (object === hull.current) return false;
      if (cardIdOf(object) || giftSlotOf(object) !== undefined) return true;
    }
    return false;
  };

  /**
   * Tap and hover for a pet. Its bubble and tip go just above its ears, not over its face where the finger
   * was, and are kept inside the stage. Each pet stops its own events, so one tap never reaches two.
   */
  /** A press on a pet that moves becomes a stroke; one that does not is left to be a tap. */
  const startStroke = (id: 'cat' | 'dog', model: typeof cat | typeof dog, e: ThreeEvent<PointerEvent>) => {
    const brain = props[id], petter = props.petting?.[id] as Petter<string> | undefined, start = e.nativeEvent;
    const eating = () => !!props.feed?.[id].bowl;
    if (!brain || !petter || start.button !== 0 || !start.isPrimary || abandonDrag.current || zooming.current?.panning || onlyTheBox(e) || !petter.can(brain, eating())) return;
    // nothing behind the pet is to be picked up by this press
    e.stopPropagation();
    press.current = start.pointerId;
    let last = { x: start.clientX, y: start.clientY };
    /** Where a point of the scene is drawn, in the page. */
    const drawn = (at: THREE.Vector3) => {
      const box = gl.domElement.getBoundingClientRect(), p = at.clone().project(camera);
      return { x: box.left + ((p.x + 1) / 2) * box.width, y: box.top + ((1 - p.y) / 2) * box.height };
    };
    abandonDrag.current = followDrag(start, {
      move: (ev) => {
        if (!petter.stroking) {
          if (!petter.start(brain, eating())) return;
          rubbed.current = true;
          orbit.stop();
          leaveRef.current();
        }
        const spot = FAVORITE_SPOTS[id];
        const at = model.touch(spot.part, spot.at, new THREE.Vector3());
        const middle = drawn(at), edge = drawn(at.clone().add(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(spot.radius)));
        const head = drawn(model.touch('head', [0, 0, 0], new THREE.Vector3()));
        const clamp = (v: number) => THREE.MathUtils.clamp(v / 80, -1, 1);
        petter.rub(Math.hypot(ev.clientX - last.x, ev.clientY - last.y),
          Math.hypot(ev.clientX - middle.x, ev.clientY - middle.y) < Math.hypot(edge.x - middle.x, edge.y - middle.y),
          { x: clamp(ev.clientX - head.x), y: clamp(head.y - ev.clientY) });
        last = { x: ev.clientX, y: ev.clientY };
      },
      drop: () => petter.end(),
      cancel: () => petter.end(),
      end: () => {
        petter.end();
        press.current = null;
        abandonDrag.current = null;
      },
    });
  };

  const petEvents = (id: 'cat' | 'dog', model: typeof cat | typeof dog, tap?: (x: number, y: number) => void) => {
    return {
      onPointerDown: (e: ThreeEvent<PointerEvent>) => startStroke(id, model, e),
      onClick: (e: ThreeEvent<MouseEvent>) => {
        if (onlyTheBox(e) || !isClick(e)) return;
        tapped(() => {
          const [x, y] = overHead(model);
          tap?.(x, y + 30);
        });
      },
      onPointerMove: (e: ThreeEvent<PointerEvent>) => {
        if (onlyTheBox(e)) return;
        e.stopPropagation();
        if (e.nativeEvent.pointerType === 'touch' || dragged.current || props.petting?.[id].stroking) return;
        gl.domElement.style.cursor = 'pointer';
        const [x, y] = overHead(model);
        overPet.current = { id, x, y };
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
      <primitive object={bowls.group} />
      <primitive object={bliss.cat.group} />
      <primitive object={bliss.dog.group} />
      <primitive object={prints.mesh} />
      {props.cat && <primitive object={cat.group} {...petEvents('cat', cat, props.onCat)} />}
      {props.dog && <primitive object={dog.group} {...petEvents('dog', dog, props.onDog)} />}
      {/* a watched pet is seen through the tree, so then nothing of the tree takes a tap or a press */}
      <primitive
        object={scenery.gifts.group}
        onClick={watching ? undefined : (e: ThreeEvent<MouseEvent>) => { const slot = giftSlotOf(e.object); if (isClick(e) && slot !== undefined) tapped(() => props.onGift(slot)); }}
        onPointerMove={watching ? undefined : (e: ThreeEvent<PointerEvent>) => { const slot = giftSlotOf(e.object); hover(e, slot === undefined ? undefined : `gift:${slot}`); }}
        onPointerOut={watching ? undefined : leave}
      />
      <primitive
        object={hanging.group}
        onClick={watching ? undefined : (e: ThreeEvent<MouseEvent>) => { const id = cardIdOf(e.object); if (isClick(e) && id) tapped(() => props.onCard(id)); }}
        onPointerDown={watching ? undefined : startDrag}
        onPointerMove={watching ? undefined : (e: ThreeEvent<PointerEvent>) => hover(e, cardIdOf(e.object))}
        onPointerOut={watching ? undefined : leave}
      />
      <primitive
        object={topper}
        onClick={watching ? undefined : (e: ThreeEvent<MouseEvent>) => { if (isClick(e)) tapped(() => props.onTopper()); }}
        onPointerMove={watching ? undefined : (e: ThreeEvent<PointerEvent>) => hover(e, 'topper')}
        onPointerOut={watching ? undefined : leave}
      />
      {/* invisible hull: blocks clicks on cards behind the tree, and is what a dragged card slides over */}
      <mesh
        ref={hull}
        position={[0, BOTTOM_Y + bodyH / 2, 0]}
        onClick={watching ? undefined : (e) => e.stopPropagation()}
        onPointerMove={watching ? undefined : (e) => e.stopPropagation()}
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
