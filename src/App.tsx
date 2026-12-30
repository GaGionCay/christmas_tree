import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from './store';
import type { Category, Role, Tree, TreePos } from './types';
import { recordMove, undoable, type Move } from './lib/moves';
import { mergeTrees } from './lib/share';
import { readShareHash, type LinkError } from './lib/link';
import { readLive, setFollowed } from './lib/liveKeys';
import { useLiveGift } from './lib/useLiveGift';
import { origins } from './services/liveShare';
import LiveStatus from './components/LiveStatus';
import { sameTree, treeStorage } from './services/treeStorageService';
import WelcomeGift from './components/WelcomeGift';
import WelcomeGuide from './components/WelcomeGuide';
import { guideSeen, markGuideSeen } from './lib/guide';
import LinkErrorBanner from './components/LinkErrorBanner';
import { TREE_FILE_FEATURES } from './data/settings';
import { setCardOpen } from './services/petVoice';
import { TEMPLATES, applyTemplate, emptyTree, newTreeFrom, type Template } from './data/templates';
import { concealPhotos, giftShell } from './lib/workspace';
import WorkspaceTabs from './components/WorkspaceTabs';
import PartnerEmpty from './components/PartnerEmpty';
import MyTreeEmpty from './components/MyTreeEmpty';
import LibraryPanel from './components/LibraryPanel';
import ShareModal from './components/ShareModal';
import { TemplateGrid } from './components/TemplateGallery';
import { audioEngine, musicThemeOf, videoShown } from './services/audioEngine';
import type { CameraCommand } from './three/TreeScene';
import Sidebar, { type View } from './components/Sidebar';
import Stage from './components/Stage';
import Particles from './components/Particles';
import Fireworks, { type FireworksHandle } from './components/Fireworks';
import { occasionLook, skyGradient } from './lib/occasion';
import BuildPanel from './components/BuildPanel';
import CardsPanel, { type CardsTab } from './components/CardsPanel';
import CardEditor from './components/CardEditor';
import CardModal from './components/CardModal';
import GiftReveal from './components/GiftReveal';
import { isLixi, slotsOf, wordsFor } from './lib/gifts';
import Gallery from './components/Gallery';
import SettingsModal from './components/SettingsModal';
import Backdrop from './components/Backdrop';
import Finale from './components/Finale';
import RenderDialog from './components/RenderDialog';
import { Modal } from './components/ui';
import UnsavedDialog from './components/UnsavedDialog';
import ResizeHandle from './components/ResizeHandle';
import { clampPanel, loadPanelWidth, savePanelWidth, loadPanelState, savePanelState } from './lib/panel';
import Presence from './components/Presence';
import MenuDock from './components/MenuDock';
import { isDesktop, loadSidebarHidden, saveSidebarHidden, watchDesktop } from './lib/sidebar';
import { skyLaunches, stageRules, type StageMode } from './lib/interaction';

const NARROW = '(max-width: 639px)';
const isNarrow = () => !!globalThis.matchMedia?.(NARROW).matches;
const watchNarrow = (changed: () => void) => {
  const query = globalThis.matchMedia?.(NARROW);
  query?.addEventListener('change', changed);
  return () => query?.removeEventListener('change', changed);
};
const watchViewport = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};

export default function App() {
  const { t, lang, tree, role, canEdit, partner, progress, setTree, openTree, updateReceived, switchTab, saveToLibrary, hasUnsavedChanges, deleteTree, storageError, mineEmpty } = useStore();
  const gift = role === 'received';
  const empty = gift && !partner;
  const fresh = !gift && mineEmpty;
  const audioError = useSyncExternalStore(audioEngine.subscribe, () => audioEngine.getSnapshot().error);
  const video = useSyncExternalStore(audioEngine.subscribe, () => videoShown(audioEngine.getSnapshot()));
  const fireworks = useRef<FireworksHandle>(null);
  // the music follows the holiday on screen, however it got there: chosen, generated or received
  useEffect(() => audioEngine.setTheme(musicThemeOf(tree.occasion)), [tree.occasion]);
  // a reload comes back with the editing panel as it was, from the very first paint
  const [restored] = useState(() => (canEdit && !fresh ? loadPanelState() : null));
  const [view, setView] = useState<View>(restored?.view ?? 'explore');
  const [openMode, setOpenMode] = useState(false);
  /** The pet being watched up close: then only the pet's own controls stay over the 3D view. */
  const [watching, setWatching] = useState<'cat' | 'dog' | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // the box being unwrapped, and the one picked for editing in Build Tree
  const [reveal, setReveal] = useState<{ slot: number; preview?: boolean } | null>(null);
  const [giftSlot, setGiftSlot] = useState<number | null>(null);
  // kept here so it survives the card editor taking over the panel
  const [cardsTab, setCardsTab] = useState<CardsTab>('cards');
  const [drawer, setDrawer] = useState(false);
  // the menu put away, to give the tree the whole width; only where it is a column of its own
  const [menuHidden, setMenuHidden] = useState(loadSidebarHidden);
  const desktop = useSyncExternalStore(watchDesktop, isDesktop);
  // focus that was on a control about to go moves to its opposite number
  const refocus = useRef(false);
  const [stageMode, setStageMode] = useState<StageMode>('open');
  // the editing panel folded down to its title bar, to give the tree the whole screen
  const [collapsed, setCollapsed] = useState(restored?.collapsed ?? false);
  // on a phone the panel is a sheet from the bottom; wider screens have it at the side, at a width of one's own
  const narrow = useSyncExternalStore(watchNarrow, isNarrow);
  const viewport = useSyncExternalStore(watchViewport, () => innerWidth);
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth);
  const [resizing, setResizing] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [command, setCommand] = useState<CameraCommand | null>(null);
  // 'summary' is the finale shown again after re-reading a card from it: no second celebration
  const [finale, setFinale] = useState<false | 'celebrate' | 'summary'>(false);
  const backToFinale = useRef(false);
  const [rendering, setRendering] = useState(false);
  const [welcome, setWelcome] = useState<Tree | null>(null);
  // the welcome guide: open on a first visit, and whenever “?” is pressed
  const [guide, setGuide] = useState(() => !guideSeen());
  // a gift link is greeted before anything else, so the guide waits while one is being read
  const [arriving, setArriving] = useState(() => /^#(tree|share|live)=/.test(location.hash));
  const [linkError, setLinkError] = useState<LinkError | null>(null);
  const [incoming, setIncoming] = useState<Tree | null>(null);
  const showGuide = guide && !arriving && !welcome && !incoming;
  const closeGuide = () => { markGuideSeen(); setGuide(false); };
  const [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false);
  const [giftBack, setGiftBack] = useState(false);
  // the type of the card being written; null when the form is not open for a new card
  const [composing, setComposing] = useState<Category | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const draftDirty = useRef(false);
  const [askNew, setAskNew] = useState(false);
  const [settings, setSettings] = useState(false);
  const [browsing, setBrowsing] = useState(false);

  const opened = tree.cards.filter((c) => progress.opened.includes(c.id)).length;
  const unlocked = tree.cards.length > 0 && opened === tree.cards.length;
  const space = `${role}:${tree.id}`;
  const stageTree = useMemo(() => (gift ? concealPhotos(tree, progress.opened) : tree), [gift, tree, progress.opened]);

  // Celebrate the moment the last card is opened, once that card is closed.
  const finaleDue = useRef(false);
  const before = useRef({ unlocked, space });
  useEffect(() => {
    if (unlocked && !before.current.unlocked && before.current.space === space) finaleDue.current = true;
    if (!unlocked) finaleDue.current = false;
    before.current = { unlocked, space };
    if (finaleDue.current && !activeId) { finaleDue.current = false; setFinale('celebrate'); }
  }, [unlocked, activeId, space]);

  // set when a gift arrives, so its tab starts in Open Cards mode
  const openOnArrival = useRef(false);
  const shownSpace = useRef(space);
  useEffect(() => {
    // not on arrival, which would unfold a panel restored folded
    if (shownSpace.current === space) return;
    shownSpace.current = space;
    setActiveId(null);
    setReveal(null);
    setGiftSlot(null);
    setFocusId(null);
    setSelectedId(null);
    setComposing(null);
    setAskNew(false);
    setMoves([]);
    setStageMode('open');
    setCollapsed(false);
    backToFinale.current = false;
    setOpenMode(openOnArrival.current);
    openOnArrival.current = false;
  }, [space]);

  // the last gift was deleted, or there is no tree of your own: close whatever was open over it
  useEffect(() => {
    if (!empty && !fresh) return;
    setView('explore');
    setFinale(false);
    setRendering(false);
  }, [empty, fresh]);

  useEffect(() => {
    savePanelState(view === 'build' || view === 'cards' ? { view, collapsed } : null);
  }, [view, collapsed]);
  // true from the second render on: what is there from the start does not slide in
  const appeared = useRef(false);
  useEffect(() => { appeared.current = true; }, []);

  const flash = (code: string, ms = 3000) => {
    setNotice(code);
    setTimeout(() => setNotice((n) => (n === code ? '' : n)), ms);
  };

  // said out loud: the settings dialog that also reports it may well be closed
  useEffect(() => { if (audioError) flash('track-failed', 6000); }, [audioError]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * A tree from a partner is saved to their tab at once. From a link or a file picked in the error
   * banner it is announced first; from the partner tab itself it opens straight into Open Cards.
   */
  const receive = async (next: Tree, announce = false) => {
    setIncoming(null);
    setSharing(false);
    setReveal(null);
    setGiftBack(false);
    setSettings(false);
    setFinale(false);
    setRendering(false);
    setDrawer(false);
    setLinkError(null);
    setWelcome(null);
    setBrowsing(false);
    setView('explore');
    const alreadyHeld = !!partner && partner.id === next.id && sameTree(partner, next);
    const alreadyShowing = role === 'received' && partner?.id === next.id;
    openOnArrival.current = !announce && !alreadyShowing;
    // opening a live link again brings its gift up to date, rather than filing the older one as a copy
    const origin = origins.get(next);
    const update = !!origin && readLive().in[next.id]?.id === origin.id;
    const opened = await openTree(next, 'received', { update });
    // a gift opened any other way stops following the link it once came from
    if (opened) try { setFollowed(next.id, origin ?? null); } catch { flash('save-failed'); }
    if (!opened) {
      openOnArrival.current = false;
      flash('save-failed');
    } else if (announce) {
      if (!alreadyHeld && !update) setWelcome(next);
    } else if (alreadyShowing) setOpenMode(true);
  };
  const receiveRef = useRef(receive);
  receiveRef.current = receive;

  // Couple links: #tree=<compressed json>, or #share=<cloud id>
  useEffect(() => {
    const load = async () => {
      const hash = location.hash;
      const reading = readShareHash(hash);
      // cleared before any await, so a link is handled once and a reload does not greet again
      const linked = /^#(tree|share|live)=/.test(hash);
      if (linked) history.replaceState(null, '', location.pathname + location.search);
      const result = await reading;
      if (!result) {
        if (linked) setArriving(false);
        return;
      }
      if ('tree' in result) await receiveRef.current(result.tree, true);
      else {
        setWelcome(null);
        setView('explore');
        switchTab('mine');
        setLinkError(result.error);
      }
      setArriving(false);
    };
    void load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [switchTab]);

  useLiveGift(partner?.id, async (next) => {
    if (partner && sameTree(partner, next)) return true;
    const ok = await updateReceived(next);
    if (ok) flash('gift-updated', 5000);
    return ok;
  }, () => flash('live-stopped', 6000));

  const openCard = useCallback((id: string) => { setActiveId(id); setFocusId(id); setDrawer(false); }, []);
  const closeCard = () => {
    setActiveId(null);
    setFocusId(null); // a focused card is highlighted, which would hide that it is now dimmed
    if (backToFinale.current) { backToFinale.current = false; setFinale('summary'); }
  };
  const reread = (id: string) => { backToFinale.current = true; setFinale(false); openCard(id); };

  const goto = (v: View) => {
    setComposing(null);
    setDrawer(false);
    setGiftSlot(null);
    setSelectedId(null);
    setFocusId(null);
    setStageMode('open');
    setCollapsed(false);
    setView(v);
    if (v !== 'explore') setOpenMode(false);
  };
  const toggleOpenMode = (on: boolean) => {
    setOpenMode(on);
    if (on) { setView('explore'); setSelectedId(null); setDrawer(false); }
    else setFocusId(null);
  };

  // the pets are silent while a card, or anything opened like one, is on the screen
  const reading = openMode || !!activeId || !!reveal || !!finale || !!welcome;
  useEffect(() => setCardOpen(reading), [reading]);

  // another tree, tab or tool, or cards to open: the watching is over
  useEffect(() => setWatching(null), [role, view, tree.id, openMode]);
  useEffect(() => {
    if (!watching) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setWatching(null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [watching]);

  // Escape leaves Open Cards mode.
  useEffect(() => {
    if (!openMode || activeId || reveal || finale || rendering || incoming || welcome || sharing || giftBack || settings || showGuide) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && toggleOpenMode(false);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // Escape puts the editing panel away and “\” toggles it, unless something on top of it wants the key
  useEffect(() => {
    if (view !== 'build' && view !== 'cards') return;
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'Escape' && e.key !== '\\') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]') || (e.target as Element).closest?.('input, textarea, select')) return;
      setCollapsed((c) => e.key === 'Escape' || !c);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [view]);

  const toggleMenu = () => {
    refocus.current = !!document.activeElement?.closest('#app-menu, [data-menu-dock]');
    saveSidebarHidden(!menuHidden);
    setMenuHidden(!menuHidden);
  };
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    // the button may still be off the screen: focusing it must not scroll the page to it
    document.getElementById(menuHidden ? 'menu-show' : 'menu-hide')?.focus({ preventScroll: true });
  }, [menuHidden]);
  // “[” puts the menu away and brings it back
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !isDesktop()) return;
      if (document.querySelector('[role="dialog"]') || (e.target as Element).closest?.('input, textarea, select, [contenteditable="true"]')) return;
      toggleMenu();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const rules = stageRules({ view, canEdit, mode: stageMode });
  /** Something typed in a card form is never dropped by moving elsewhere in the panel. */
  const unsaved = () => {
    if (!draftDirty.current) return false;
    flash('card-unsaved');
    return true;
  };
  /** A card tapped on the tree while editing cards: its row opens in the panel. */
  const pickCard = (id: string) => {
    setCardsTab('cards');
    // while arranging, a folded panel stays out of the way
    if (stageMode === 'open') setCollapsed(false);
    if ((id === selectedId && composing === null) || unsaved()) return;
    setComposing(null);
    setSelectedId(id);
  };
  const onCard = (id: string) => (rules.selectCard ? pickCard(id) : openCard(id));
  const onGift = (slot: number) => {
    // the box's editor is in the panel, so bring the panel back
    if (rules.pickGift) { setGiftSlot(slot); setCollapsed(false); }
    else { setDrawer(false); setReveal({ slot }); }
  };
  const placeCard = (id: string, pos: TreePos) =>
    setTree((x) => ({ ...x, cards: x.cards.map((c) => (c.id === id ? { ...c, pos } : c)) }));
  /** Every move of a card goes through here, so that it can be undone. */
  const moveCard = (id: string, pos: TreePos, via: Move['via']) => {
    const from = tree.cards.find((c) => c.id === id)?.pos;
    if (!from) return;
    setMoves((m) => recordMove(undoable(m, tree.cards), { id, from, to: pos, via, at: Date.now() }));
    placeCard(id, pos);
  };
  const undoList = undoable(moves, tree.cards);
  const undoMove = () => {
    const last = undoList.at(-1);
    if (!last) return;
    setMoves(undoList.slice(0, -1));
    placeCard(last.id, last.from);
  };
  const canUndo = view === 'cards' && canEdit && undoList.length > 0;

  // Ctrl or ⌘ Z undoes a move, but leaves typing to the field's own undo
  useEffect(() => {
    if (!canUndo) return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]') || (e.target as Element).closest?.('input:not([type=range]), textarea, select')) return;
      e.preventDefault();
      undoMove();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  /** Picking a card in the panel's list is a wish to edit it, so the tree starts taking moves. */
  const selectFromPanel = (id: string | null) => {
    if (unsaved()) return;
    setSelectedId(id);
    if (id) setStageMode('arrange');
  };
  const onTopper = () => {
    if (unlocked) setFinale('celebrate');
    else {
      setNotice('locked');
      setTimeout(() => setNotice((n) => (n === 'locked' ? '' : n)), 3000);
    }
  };

  const switchSpace = (next: Role) => {
    if (next === role) return;
    setView('explore');
    setDrawer(false);
    setSharing(false);
    setGiftBack(false);
    setBrowsing(false);
    switchTab(next);
  };

  /** Importing from My Tree asks what the file is: it may be your own backup. */
  const accept = async (mode: 'gift' | 'mine' | 'merge') => {
    if (!incoming) return;
    if (mode === 'gift') return receive(incoming);
    if (mode === 'merge') setTree((mine) => mergeTrees(mine, incoming));
    else if (!(await openTree(incoming, 'mine'))) return flash('save-failed');
    setIncoming(null);
    goto('explore');
  };

  /** Gift-back: over to My Tree with the names swapped, then pick a theme. */
  const startGiftBack = async () => {
    if (!partner) return;
    setFinale(false);
    if (!(await openTree(giftShell(partner, lang), 'mine'))) return flash('save-failed');
    goto('build');
    setGiftBack(true);
  };
  const pickGiftTemplate = (templateId: string) => {
    const tpl = TEMPLATES.find((x) => x.id === templateId) ?? TEMPLATES[0];
    setTree((x) => applyTemplate(x, tpl, true, lang));
    setGiftBack(false);
  };
  /** The empty state's shortcut: a first tree made from a template. */
  const startFromTemplate = async (tpl: Template) => {
    setBrowsing(false);
    if (await openTree(newTreeFrom(tree, tpl, lang), 'mine')) goto('build');
    else flash('save-failed');
  };
  const deleteGift = async () => {
    if (!confirm(t(`Delete the gift “${tree.title}”? Its opened cards and replies are forgotten too.`, `Xóa món quà “${tree.title}”? Thiệp đã mở và câu trả lời cũng bị xóa.`))) return;
    try {
      const next = await deleteTree(tree.id, 'received');
      if (next) flash('next-gift');
    } catch { flash('delete-failed'); }
  };
  const keepCopy = async () => {
    try {
      const { live } = await saveToLibrary();
      flash(live ? `live-${live}` : 'saved', live && live !== 'sent' ? 6000 : 3000);
    } catch { flash('save-failed'); }
  };

  /** A blank tree in My Tree, keeping the names and card types. */
  const createTree = async (discard = false) => {
    setAskNew(false);
    const blank = { ...emptyTree(lang), fromName: tree.fromName, forName: tree.forName, cardTypes: tree.cardTypes };
    if (await openTree(blank, 'mine', { discard, pristine: true })) goto('build');
    else flash('save-failed');
  };
  const newTree = async () => {
    setDrawer(false);
    if (await hasUnsavedChanges()) setAskNew(true);
    else await createTree();
  };
  const saveAndCreateTree = async () => {
    // saved explicitly: a tree without cards would otherwise not be kept
    try {
      const { live } = await saveToLibrary();
      if (live === 'failed') flash('live-failed', 6000);
    }
    catch { setAskNew(false); return flash('save-failed'); }
    await createTree();
  };

  const panelTitle: Record<View, string> = {
    explore: '',
    build: t('Build Tree', 'Trang trí cây'),
    cards: t('Edit Cards', 'Sửa thiệp'),
    gallery: t('Gift Gallery', 'Kho quà tặng'),
    library: gift ? t('Received Gifts', 'Quà đã nhận') : t('My Trees', 'Cây đã lưu'),
  };
  const selected = tree.cards.find((c) => c.id === selectedId);
  // only a new card takes over the panel; an existing one is edited under its row
  const showEditor = canEdit && view === 'cards' && composing !== null;
  const closeEditor = () => setComposing(null);
  const addCard = (category: Category) => {
    if (unsaved()) return;
    setSelectedId(null);
    setComposing(category);
  };
  const changeCardsTab = (tab: CardsTab) => { if (tab === 'cards' || !unsaved()) setCardsTab(tab); };
  const wide = view === 'gallery' || view === 'library';
  // Build Tree and Edit Cards sit beside the tree and can be folded away
  const docked = view === 'build' || view === 'cards';
  // at the side a put-away panel slides off the screen; as a bottom sheet it folds to its title
  const folded = docked && collapsed && narrow;
  const slid = docked && collapsed && !narrow;
  const width = clampPanel(panelWidth, viewport);
  const hideLabel = t('Collapse control panel', 'Thu gọn bảng điều khiển');
  const showLabel = t('Expand control panel', 'Mở rộng bảng điều khiển');
  /** A new card stays open in the list, so it can be placed. */
  const saved = (id: string) => { closeEditor(); setSelectedId(id); };
  const zoom = (type: CameraCommand['type']) => setCommand((c) => ({ type, n: (c?.n ?? 0) + 1 }));

  return (
    <div className="flex h-dvh">
      <Backdrop />
      {drawer && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside id="app-menu" inert={menuHidden && desktop} className={`glass ${gift ? '!border-rose-400/40' : '!border-amber-300/30'} fixed inset-y-0 left-0 z-40 w-[calc(300px+env(safe-area-inset-left))] max-w-[85vw] shrink-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] transition-[translate,visibility] duration-300 ease-panel motion-reduce:transition-none lg:static lg:translate-x-0 ${drawer ? 'translate-x-0' : 'invisible -translate-x-full'} lg:duration-[250ms] ${menuHidden
        // its column narrows to nothing and the page beside it widens with it, so the two cannot come apart;
        // visibility waits for it to be gone, and returns at once
        ? 'lg:invisible lg:-ml-[calc(300px+env(safe-area-inset-left))] lg:motion-safe:transition-[margin,visibility]'
        : 'lg:visible lg:motion-safe:transition-[margin]'}`}>
        <Sidebar view={view} onView={goto} onNewTree={() => void newTree()} onOpenCard={openCard}
          autoRotate={autoRotate} onRotate={() => setAutoRotate((v) => !v)} onZoom={zoom} onHide={toggleMenu} />
      </aside>

      <main className={`flex min-w-0 flex-1 flex-col ${menuHidden ? '' : 'lg:[--sal:0px]'}`}>
        <div className={`glass z-20 flex items-center gap-2 border-x-0 border-t-0 pl-[calc(0.75rem+var(--sal))] pr-[calc(0.75rem+var(--sar))] pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] short:pb-1 ${gift ? '!border-b-rose-400/40' : '!border-b-amber-300/40'}`}>
          <button className="btn glass lg:hidden" onClick={() => setDrawer(true)} aria-label={t('Open menu', 'Mở menu')}>☰</button>
          <WorkspaceTabs onSwitch={switchSpace} />
          {/* a phone's bar has no room for it, so there it hangs below, clear of Open Cards; under a gift's banner, on the other side */}
          <button className={`btn glass shrink-0 font-bold max-sm:absolute max-sm:top-full max-sm:!rounded-full max-sm:!bg-slate-900/55 ${gift && view === 'explore' ? 'max-sm:left-[calc(0.75rem+var(--sal))] max-sm:mt-40' : 'max-sm:right-[calc(0.75rem+var(--sar))] max-sm:mt-16'} ${linkError ? 'max-sm:hidden' : ''} ${watching ? 'max-sm:hidden' : ''}`}
            onClick={() => setGuide(true)} aria-haspopup="dialog" aria-label={t('How to use', 'Hướng dẫn')} title={t('How to use', 'Hướng dẫn')}>?</button>
          <button className="btn glass shrink-0" onClick={() => setSettings(true)} aria-haspopup="dialog" aria-label={t('Settings', 'Cài đặt')}>⚙️ <span className="max-md:hidden">{t('Settings', 'Cài đặt')}</span></button>
        </div>
        {linkError && <LinkErrorBanner error={linkError} onImport={(next) => void receive(next, true)} onDismiss={() => { setLinkError(null); switchTab('mine'); }} />}
        <div role="tabpanel" className="relative min-h-0 flex-1 overflow-clip" style={{ '--panel': `${width}px` } as CSSProperties}>
        {/* the occasion's sky, behind everything; a video backdrop takes its place */}
        {!empty && !fresh && !video && <div aria-hidden className="absolute inset-0" style={{ background: skyGradient(tree.occasion) }} />}
        {empty ? <PartnerEmpty onImport={(next) => void receive(next)} /> : fresh ? <MyTreeEmpty onNew={() => void newTree()} onTemplates={() => setBrowsing(true)} /> : (
        <>
        {/* side panels shrink the stage so the tree and its gift boxes stay visible and tappable while editing */}
        <div data-testid="stage" className={`absolute inset-0 ${resizing ? '' : 'transition-[right,bottom] duration-300 ease-panel motion-reduce:transition-none'} ${!docked ? '' : collapsed ? 'max-sm:bottom-[calc(4rem+var(--sab))] max-sm:top-14' : 'max-sm:bottom-1/2 max-sm:top-14 sm:right-[calc(var(--panel)+12px+var(--sar))]'}`}>
        {/* the edge toward the panel fades into the sky behind, so the narrowed scene has no hard border */}
        <div className={`stage-edge absolute inset-0 ${docked && !collapsed ? 'stage-edge-soft' : ''}`}>
          <Stage tree={stageTree} locked={!unlocked} autoRotate={autoRotate} command={command} watch={watching} onWatch={setWatching}
            view={{ opened: new Set(progress.opened), openMode, focusId: view === 'cards' ? focusId ?? selectedId : focusId, hoverId: null }}
            onDrag={rules.drag ? (id, pos) => { pickCard(id); moveCard(id, pos, 'drag'); } : undefined}
            onCard={onCard} onTopper={onTopper} onGift={onGift}
            onSky={skyLaunches({ occasion: tree.occasion, view, canEdit, mode: stageMode }) ? (x, y) => fireworks.current?.launch(x, y) : undefined} />
        </div>
        {tree.occasion && !watching && (
          <>
            <Fireworks key={space} ref={fireworks} colors={occasionLook(tree.occasion).fireworks} distant={occasionLook(tree.occasion).distant} />
            {/* halfway down the side, clear of the header, the gift banner and the footer at every size */}
            <button type="button" className="btn glass absolute right-[calc(0.5rem+var(--sar))] top-1/2 z-10 -translate-y-1/2 max-sm:left-[calc(0.5rem+var(--sal))] max-sm:right-auto" onClick={() => fireworks.current?.volley()} aria-label={t('Firework Show', 'Bắn pháo hoa')}>
              🎆 <span className="max-md:hidden">{t('Firework Show', 'Bắn pháo hoa')}</span>
            </button>
          </>
        )}
        {/* in Build Tree the second mode is for gift boxes, so it is only offered when there are some */}
        {!watching && docked && canEdit && (view === 'cards' || tree.decor.includes('gifts')) && (
          <div role="group" aria-label={t('Tapping the tree', 'Khi chạm vào cây')} className="glass absolute left-[calc(0.5rem+var(--sal))] top-1 z-10 flex gap-1 rounded-2xl p-1 sm:top-[4.5rem] short:top-14">
            {([
              ['open', view === 'cards' ? `👆 ${t('Select', 'Chọn')}` : `👆 ${t('Open', 'Mở xem')}`],
              ['arrange', view === 'cards' ? `✋ ${t('Arrange', 'Sắp xếp')}` : `${wordsFor(tree).icon} ${isLixi(tree) ? t('Edit lì xì', 'Chỉnh lì xì') : t('Edit box', 'Chỉnh hộp')}`],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className={`btn !px-2 !py-1 text-xs ${stageMode === id ? 'btn-on' : ''}`} aria-pressed={stageMode === id}
                onClick={() => { setStageMode(id); setFocusId(null); }}>
                {label}
              </button>
            ))}
          </div>
        )}
        {canUndo && !watching && (
          // under the mode switch, clear of the tree and the panel
          <button type="button" className="btn glass absolute left-[calc(0.5rem+var(--sal))] top-14 z-10 !py-1 text-xs !bg-slate-900/55 sm:top-[7.75rem] short:top-[6.5rem]" onClick={undoMove}>
            ↶ {t('Undo move', 'Hoàn tác di chuyển')}
          </button>
        )}
        </div>
        <Particles occasion={tree.occasion} />

        {/* watching a pet, the page's own bars are out of its way */}
        <div className={watching ? 'hidden' : 'contents'}>
        <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 py-3 pl-[calc(0.75rem+var(--sal))] pr-[calc(0.75rem+var(--sar))]">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-serif text-lg font-semibold [text-shadow:0_1px_6px_rgb(20_10_40/0.75)] sm:text-2xl">{tree.title}</h2>
            <div className="flex items-baseline gap-2">
              {(tree.fromName || tree.forName) && <p className="truncate text-xs text-slate-100 [text-shadow:0_1px_4px_rgb(20_10_40/0.9)]">{[tree.fromName, tree.forName].filter(Boolean).join(' ♥ ')}</p>}
              {!gift && <LiveStatus treeId={tree.id} compact className="shrink-0 [text-shadow:0_1px_4px_rgb(20_10_40/0.9)]" />}
            </div>
          </div>
          {!gift && (
            <>
              <button className="btn glass pointer-events-auto !bg-slate-900/55" onClick={() => void keepCopy()} aria-label={t('Save to My Trees', 'Lưu vào Cây đã lưu')}>💾 <span className="max-md:hidden">{t('Save', 'Lưu')}</span></button>
              <button className="btn glass pointer-events-auto !bg-slate-900/55" onClick={() => setSharing(true)} aria-label={t('Share', 'Chia sẻ')}>🔗 <span className="max-md:hidden">{t('Share', 'Chia sẻ')}</span></button>
            </>
          )}
          <button className={`btn glass pointer-events-auto ${openMode ? 'btn-on' : '!bg-slate-900/55'}`} aria-pressed={openMode} onClick={() => toggleOpenMode(!openMode)}>
            💌 <span className="max-sm:sr-only">{t('Open Cards', 'Mở thiệp')}</span>
          </button>
        </header>

        {gift && view === 'explore' && (
          <div className="glass absolute left-[calc(0.75rem+var(--sal))] right-[calc(0.75rem+var(--sar))] top-16 z-10 flex flex-wrap items-center gap-2 rounded-2xl !border-rose-400/40 px-3 py-2 lg:top-[4.5rem]">
            <p className="min-w-0 basis-full truncate text-sm sm:flex-1 sm:basis-0">
              🎁 {tree.fromName ? t(`A gift from ${tree.fromName}`, `Quà từ ${tree.fromName}`) : t('A gift for you', 'Một món quà cho bạn')}
            </p>
            <button className="btn btn-gold !py-1 text-xs" onClick={() => void startGiftBack()}>🎁 {t('Create a Tree Back', 'Tạo cây tặng lại')}</button>
            <button className="btn !py-1 text-xs" onClick={() => void deleteGift()} aria-label={t('Delete this gift', 'Xóa món quà này')}>🗑</button>
          </div>
        )}

        {openMode && (
          <div data-bottom-bar className="glass pop absolute bottom-[calc(5rem+var(--sab))] left-1/2 w-[min(92%,360px)] -translate-x-1/2 rounded-2xl p-3 text-center short:bottom-[calc(0.75rem+var(--sab))] short:!p-2">
            <p className="text-sm font-semibold">{t(`${opened} / ${tree.cards.length} cards opened`, `Đã mở ${opened} / ${tree.cards.length} thiệp`)}</p>
            <div role="progressbar" aria-valuenow={opened} aria-valuemin={0} aria-valuemax={tree.cards.length} className="my-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-amber-300 transition-all" style={{ width: `${tree.cards.length ? (opened / tree.cards.length) * 100 : 0}%` }} />
            </div>
            {unlocked
              ? <button className="btn btn-gold w-full !py-1" onClick={() => setFinale('celebrate')}>🎉 {t('Finale summary', 'Tổng kết')}</button>
              : <p className="text-xs text-slate-300">{t('Tap a glowing card to open it.', 'Chạm vào thiệp đang sáng để mở.')}</p>}
            {tree.decor.includes('gifts') && <p className="mt-1 text-xs text-amber-200">{wordsFor(tree).icon} {t(`${slotsOf(tree).filter((n) => progress.gifts?.includes(n)).length} / ${slotsOf(tree).length} ${wordsFor(tree).many[0]} opened`, `Đã mở ${slotsOf(tree).filter((n) => progress.gifts?.includes(n)).length} / ${slotsOf(tree).length} ${wordsFor(tree).many[1]}`)}</p>}
          </div>
        )}

        <footer data-bottom-bar className={`glass absolute left-[calc(0.75rem+var(--sal))] right-[calc(0.75rem+var(--sar))] bottom-[calc(0.75rem+var(--sab))] flex items-center gap-3 rounded-2xl px-4 py-2 short:left-auto short:!p-1.5 ${gift ? 'short:hidden' : ''}`}>
          <p className="min-w-0 flex-1 text-xs text-slate-300 short:hidden sm:text-sm">
            {t(`Click on any glowing tag to read a holiday wish • ${tree.cards.length} tags hung`, `Chạm vào thiệp đang sáng để đọc lời chúc • ${tree.cards.length} thiệp đã treo`)}
          </p>
          {!gift && <button className="btn btn-gold shrink-0" onClick={() => setRendering(true)}>✨ <span className="max-sm:sr-only">{t('Generate 3D Image', 'Tạo ảnh 3D')}</span></button>}
        </footer>
        </div>
        </>
        )}

        <div role="status" className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3 ${gift ? 'top-40' : 'top-16'}`}>
          {(notice || storageError) && (
            <p className="glass rounded-xl px-4 py-2 text-sm">
              {storageError
                ? TREE_FILE_FEATURES.json
                  ? t('Browser storage is nearly full or blocked. Export JSON backups, then remove large photos or old saved trees.', 'Bộ nhớ trình duyệt sắp đầy hoặc bị chặn. Hãy xuất JSON để sao lưu, rồi xóa bớt ảnh hoặc cây cũ.')
                  : t('Browser storage is nearly full or blocked. Remove large photos or old saved trees.', 'Bộ nhớ trình duyệt sắp đầy hoặc bị chặn. Hãy xóa bớt ảnh hoặc cây cũ.')
                : notice === 'saved'
                  ? t('Saved to My Trees.', 'Đã lưu vào Cây đã lưu.')
                  : notice === 'track-failed'
                    ? t('The music could not be loaded. Playing the built-in music instead.', 'Không tải được bài nhạc. Đang phát nhạc dự phòng.')
                  : notice === 'save-failed'
                    ? t('Could not save: storage is full or blocked.', 'Không lưu được: bộ nhớ đầy hoặc bị chặn.')
                : notice === 'next-gift'
                  ? t(`Deleted. Now showing “${tree.title}”, another saved gift.`, `Đã xóa. Đang hiển thị “${tree.title}”, một món quà khác đã lưu.`)
                : notice === 'delete-failed'
                  ? t('Could not delete: browser storage is blocked.', 'Không xóa được: bộ nhớ trình duyệt bị chặn.')
                : notice === 'live-sent'
                  ? t('Saved, and sent to your live link.', 'Đã lưu và gửi tới link trực tiếp.')
                : notice === 'live-failed'
                  ? t('Saved here, but the live link was not updated. Press Save again.', 'Đã lưu trên máy, nhưng link trực tiếp chưa cập nhật. Hãy bấm Lưu lần nữa.')
                : notice === 'live-gone'
                  ? t('Saved here. The live link no longer exists.', 'Đã lưu trên máy. Link trực tiếp không còn nữa.')
                : notice === 'gift-updated'
                  ? t('This gift was just updated.', 'Món quà vừa được cập nhật.')
                : notice === 'live-stopped'
                  ? t('The sender stopped sharing. You still have this copy.', 'Người gửi đã ngừng chia sẻ. Bạn vẫn giữ bản này.')
                : notice === 'card-unsaved'
                  ? t('Save or cancel the card you are writing first.', 'Hãy lưu hoặc hủy thiệp đang viết trước đã.')
                : t(`🔒 The star is locked: ${tree.cards.length - opened} card(s) left.`, `🔒 Ngôi sao đang khóa: còn ${tree.cards.length - opened} thiệp.`)}
            </p>
          )}
        </div>

        <Presence key={space} leaving={narrow ? 'invisible translate-y-[calc(100%+1rem)] opacity-0' : 'invisible translate-x-[calc(100%+1rem)] opacity-0'}>
        {view === 'explore' ? null : (
          <section aria-label={panelTitle[view]} aria-hidden={slid || undefined} inert={slid}
            className={`glass absolute z-10 flex flex-col rounded-3xl ${resizing ? '' : 'transition-[translate,opacity,visibility,width] duration-300 ease-panel motion-reduce:transition-none'} ${appeared.current ? 'starting:opacity-0 max-sm:starting:translate-y-8 sm:starting:translate-x-[calc(100%+1rem)]' : ''} ${slid ? 'invisible translate-x-[calc(100%+1rem)] opacity-0' : ''} short:!bg-slate-900/95 max-sm:left-[calc(0.5rem+var(--sal))] max-sm:right-[calc(0.5rem+var(--sar))] max-sm:bottom-[calc(0.5rem+var(--sab))] sm:right-[calc(0.75rem+var(--sar))] sm:top-16 ${folded ? '' : `short:!bottom-[calc(0.5rem+var(--sab))] short:!top-2 sm:bottom-[calc(5rem+var(--sab))] ${docked ? 'max-sm:top-1/2' : 'max-sm:top-[38%]'} ${wide ? 'sm:w-[min(640px,calc(100%-1.5rem))]' : 'sm:w-[var(--panel)]'}`}`}>
            <header className={`flex items-center justify-between gap-2 px-4 py-3 short:py-1 ${folded ? '' : 'border-b border-white/10'}`}>
              <h2 className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{showEditor ? t('New card', 'Thiệp mới') : panelTitle[view]}</h2>
              {docked && (
                <button className="btn h-8 w-8 !p-0 active:scale-90" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls="side-panel-body"
                  aria-label={collapsed ? showLabel : hideLabel} title={collapsed ? showLabel : hideLabel}>
                  <span aria-hidden>{narrow ? (collapsed ? '▴' : '▾') : '»'}</span>
                </button>
              )}
              <button className="btn h-8 w-8 !p-0" onClick={() => goto('explore')} aria-label={t('Close panel', 'Đóng bảng')}>✕</button>
            </header>
            {docked && !narrow && <ResizeHandle width={width} onWidth={setPanelWidth} onDone={savePanelWidth} onDragging={setResizing} />}
            {/* only hidden when folded, so a half-written card survives */}
            <div id="side-panel-body" hidden={folded} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              {showEditor ? (
                <CardEditor key={composing} dirty={draftDirty} category={composing} onSaved={saved} onCancel={closeEditor} />
              ) : view === 'build' && canEdit ? (
                <BuildPanel giftSlot={giftSlot} onGiftSlot={setGiftSlot} onGiftPreview={(slot) => setReveal({ slot, preview: true })} onShare={() => setSharing(true)} />
              ) : view === 'cards' && canEdit ? (
                <CardsPanel tab={cardsTab} onTab={changeCardsTab} selectedId={selectedId} onSelect={selectFromPanel} onAdd={addCard} onMove={(id, pos) => moveCard(id, pos, 'slider')}
                  editor={selected && <CardEditor key={selected.id} dirty={draftDirty} card={selected} onSaved={() => setSelectedId(null)} onCancel={() => setSelectedId(null)} />} />
              ) : view === 'library' ? (
                <LibraryPanel onImport={gift ? (next) => void receive(next) : setIncoming} onOpened={() => goto('explore')} onNew={() => void newTree()} />
              ) : view === 'gallery' ? (
                <Gallery onOpen={openCard} onExplore={() => { goto('explore'); toggleOpenMode(true); }} />
              ) : null}
            </div>
          </section>
        )}
        </Presence>
        {view !== 'explore' && slid && (
          <button type="button" autoFocus className="btn glass absolute right-[var(--sar)] top-24 z-10 !rounded-r-none !px-2 duration-300 starting:opacity-0 active:scale-95 motion-reduce:transition-none" onClick={() => setCollapsed(false)} aria-label={showLabel} title={showLabel}>
            <span aria-hidden>«</span>
          </button>
        )}
        {menuHidden && <MenuDock autoRotate={autoRotate} onShow={toggleMenu} onRotate={() => setAutoRotate((v) => !v)} onZoom={zoom} />}
        </div>
      </main>

      {activeId && tree.cards.some((c) => c.id === activeId) && (
        <CardModal id={activeId} onClose={closeCard} />
      )}
      {reveal && <GiftReveal key={reveal.slot} slot={reveal.slot} preview={reveal.preview} onClose={() => setReveal(null)} />}
      {askNew && !gift && <UnsavedDialog onSave={() => void saveAndCreateTree()} onDiscard={() => void createTree(true)} onCancel={() => setAskNew(false)} />}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
      {sharing && <ShareModal onClose={() => setSharing(false)} />}
      {giftBack && !gift && (
        <Modal label={t('Create a Tree Back', 'Tạo cây tặng lại')} onClose={() => setGiftBack(false)}>
          <div className="space-y-3">
            <h2 className="pr-10 font-serif text-xl font-bold">🎁 {t('Create a Tree Back', 'Tạo cây tặng lại')}</h2>
            <p className="text-sm text-slate-300">
              {tree.fromName || '?'} → {tree.forName || '?'} · {t('Pick a theme.', 'Chọn một chủ đề.')}
            </p>
            <TemplateGrid onPick={(tpl) => pickGiftTemplate(tpl.id)} />
          </div>
        </Modal>
      )}
      {browsing && fresh && (
        <Modal label={t('Templates', 'Mẫu cây')} onClose={() => setBrowsing(false)}>
          <div className="space-y-3">
            <h2 className="pr-10 font-serif text-xl font-bold">✨ {t('Pick a template', 'Chọn một mẫu')}</h2>
            <TemplateGrid onPick={(tpl) => void startFromTemplate(tpl)} />
          </div>
        </Modal>
      )}
      {finale && <Finale celebrate={finale === 'celebrate'} onOpenCard={reread} onGiftBack={gift ? () => void startGiftBack() : undefined} onClose={() => setFinale(false)} onSnapshot={() => { setFinale(false); setRendering(true); audioEngine.chime(); }} />}
      {rendering && <RenderDialog unlocked={unlocked} onClose={() => setRendering(false)} />}
      {welcome && (
        <WelcomeGift gift={welcome} onLater={() => setWelcome(null)} onOpen={() => { setWelcome(null); setOpenMode(true); }} />
      )}
      {showGuide && <WelcomeGuide onClose={closeGuide} />}
      {incoming && (
        <Modal label={t('Import a tree', 'Nhập cây')} onClose={() => setIncoming(null)}>
          <div className="space-y-3">
            <h2 className="pr-10 font-serif text-xl font-bold">{incoming.title}</h2>
            <p className="text-sm text-slate-300">
              {t(`${incoming.cards.length} cards`, `${incoming.cards.length} thiệp`)}
              {incoming.fromName && ` · ${t('from', 'từ')} ${incoming.fromName}`}
            </p>
            <button className="btn btn-gold w-full" onClick={() => void accept('gift')}>🎁 {t('It’s a gift for me (Received Tree tab)', 'Quà tặng mình (mở ở Cây tặng)')}</button>
            <button className="btn w-full" onClick={() => void accept('mine')}>🎄 {t('Restore as my own tree', 'Khôi phục làm cây của mình')}</button>
            <button className="btn w-full" onClick={() => void accept('merge')}>{t('Add its cards to my current tree', 'Thêm thiệp vào cây đang mở')}</button>
            <p className="text-xs text-slate-400">{t('A tree you replace is kept in My Trees.', 'Cây bị thay thế được giữ trong Cây đã lưu.')}</p>
            <button className="btn w-full" onClick={() => setIncoming(null)}>{t('Ignore', 'Bỏ qua')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
