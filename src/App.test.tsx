// @vitest-environment jsdom
import 'fake-indexeddb/auto';
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { Blob as NodeBlob } from 'node:buffer';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PHONE } from './components/PetMenu';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { guideSteps, markGuideSeen } from './lib/guide';
import { seedTree } from './data/seed';
import { TREE_FILE_FEATURES, SETTINGS_FEATURES } from './data/settings';
import { readShareHash } from './lib/link';
import { MAX_LINK_DATA, encodeTree } from './lib/share';
import { DEFAULT_TRACK, DEFAULT_TRACK_NAME, TET_TRACK, audioEngine } from './services/audioEngine';
import { treeStorage } from './services/treeStorageService';
import { StoreProvider } from './store';
import type { Tree } from './types';

// no WebGL in jsdom, so the flat tree is used; set before the app modules load
vi.hoisted(() => {
  // a video track, so that the backdrop can be tested too
  vi.stubEnv('VITE_AUDIO_TRACK_URL', './media/holiday-jazz-ambience.mp4');
  // live links are tested on their own; a real project in .env.local must not be reached from here
  vi.stubEnv('VITE_SUPABASE_URL', '');
  HTMLCanvasElement.prototype.getContext = () => null;
  // jsdom does not play media
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLMediaElement.prototype.pause = () => {};
});

// jsdom's Blob cannot stream; link compression needs one that can
beforeAll(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const visit = async (hash = '') => {
  history.replaceState(null, '', `/${hash}`);
  render(<StoreProvider><App /></StoreProvider>);
  await screen.findAllByRole('tab');
  // the tabs can show before the startup effects have run; a click or media event before that is lost
  await act(async () => {});
};
const workspaceTabs = () => within(screen.getByRole('tablist', { name: 'Không gian' }));
const selectedTab = () => workspaceTabs().getByRole('tab', { selected: true }).textContent;
const greeting = () => screen.queryByRole('dialog', { name: /Bạn nhận được một cây thông Noel/ });
const linkTo = async (tree: Tree) => `#tree=${(await encodeTree(tree)).data}`;
const gift = (): Tree => ({ ...seedTree('vi'), id: 'gift', fromName: 'Anh', note: 'Giáng sinh vui nha' });
/**
 * “Mở cây” on a gift's greeting. The app settles the new tab just after the greeting shows: a person cannot
 * beat that, but a test can, and would have Open Cards switched off again under its click.
 */
const openGift = async (name: string | RegExp = 'Mở cây') => {
  const button = await screen.findByRole('button', { name });
  await act(async () => {});
  fireEvent.click(button);
};
/** Opens the card form the only way there is: Edit Cards → Cards on Tree. */
const addCard = (type = '+ 💌 Lời chúc') => {
  fireEvent.click(screen.getByRole('button', { name: 'Sửa thiệp' }));
  fireEvent.click(screen.getByRole('button', { name: type }));
};
const clearDrafts = () => new Promise<void>((resolve) => {
  const open = indexedDB.open('merryconnect');
  open.onsuccess = () => {
    const tx = open.result.transaction(['draft', 'trees'], 'readwrite');
    tx.objectStore('draft').clear();
    tx.objectStore('trees').clear();
    tx.oncomplete = () => { open.result.close(); resolve(); };
  };
});

// everything but the guide's own tests is a return visit
beforeEach(() => markGuideSeen());
// what Settings hides is kept working, so its tests run with it turned on
beforeEach(() => {
  Object.assign(SETTINGS_FEATURES, { backup: true, sampleTree: true });
  TREE_FILE_FEATURES.json = true;
});

afterEach(async () => {
  cleanup();
  if (audioEngine.getSnapshot().playing) await audioEngine.toggle();
  await new Promise((r) => setTimeout(r, 350)); // let pending autosaves finish
  await clearDrafts();
  localStorage.clear();
  sessionStorage.clear();
});

describe('normal visit', () => {
  it('opens My Tree with no greeting and no error', async () => {
    await visit();
    expect(selectedTab()).toContain('Cây của tôi');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Trang trí cây/ })).toBeTruthy();
  });
});

describe('the welcome guide', () => {
  const guide = () => screen.queryByRole('dialog', { name: 'Gửi em bé của anh 🎄' });
  const firstVisit = async (hash = '') => { localStorage.clear(); await visit(hash); };

  it('greets a first visit with the message as written, and not the next', async () => {
    await firstVisit();
    expect(within(guide()!).getByText('Anh làm dự án này để tặng em bé của anh nhân dịp Noel. Có hơi chậm trễ, nhưng anh đã dành rất nhiều thời gian vào đây. Mong em enjoy! ❤️')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Khám phá thôi' }));
    expect(guide()).toBeNull();
    cleanup();
    await visit();
    expect(guide()).toBeNull();
  });

  it('closes on Esc and on a tap outside, and “?” brings it back', async () => {
    await firstVisit();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(guide()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hướng dẫn' }));
    fireEvent.pointerDown(guide()!);
    expect(guide()).toBeTruthy();
    fireEvent.pointerDown(guide()!.parentElement!);
    expect(guide()).toBeNull();
  });

  it('works where browser storage is shut', async () => {
    localStorage.clear();
    const shut = () => { throw new Error('denied'); };
    const spies = [vi.spyOn(Storage.prototype, 'getItem').mockImplementation(shut), vi.spyOn(Storage.prototype, 'setItem').mockImplementation(shut)];
    try {
      await visit();
      fireEvent.click(screen.getByRole('button', { name: 'Khám phá thôi' }));
      expect(guide()).toBeNull();
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });

  it('waits its turn behind a gift’s own greeting', async () => {
    await firstVisit(await linkTo(gift()));
    await waitFor(() => expect(greeting()).toBeTruthy());
    expect(guide()).toBeNull();
    await openGift();
    expect(guide()).toBeTruthy();
    // one Esc puts the guide away and leaves Open Cards as it was
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(guide()).toBeNull();
    expect(screen.getByRole('button', { name: /Mở thiệp/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('tells only of what is there', () => {
    const words = (on: Parameters<typeof guideSteps>[0]) => guideSteps(on).map(([, w]) => w);
    expect(words({ three: true, cat: true, dog: true, boxes: 'hộp quà' })).toEqual([
      'Kéo để xoay cây 360 độ', 'Lăn chuột hoặc chụm hai ngón để phóng to', 'Chạm vào Nhím và chó để vuốt ve',
      '"Ném xương" cho chó, "Ném cuộn len" cho Nhím', 'Chạm vào thiệp và hộp quà để mở',
    ]);
    expect(words({ three: false, cat: false, dog: false })).toEqual(['Chạm vào thiệp trên cây để đọc lời chúc']);
    expect(words({ three: true, cat: false, dog: true })).toContain('"Ném xương" cho chó');
  });
});

describe('shared link visit', () => {
  it('greets with the sender, switches to their tab, hides build controls and waits for a tap to play', async () => {
    await visit(await linkTo(gift()));
    await screen.findByRole('dialog', { name: 'Bạn nhận được một cây thông Noel từ Anh' });
    expect(screen.getByText('“Giáng sinh vui nha”')).toBeTruthy();
    expect(selectedTab()).toContain('Cây của Anh');
    expect(screen.queryByRole('button', { name: /Trang trí cây|Sửa thiệp|Gửi lời chúc|Chia sẻ|Tạo ảnh 3D/ })).toBeNull();
    expect(location.hash).toBe('');
    expect(audioEngine.getSnapshot().playing).toBe(false);
    await openGift();
    expect(greeting()).toBeNull();
    expect(audioEngine.getSnapshot().playing).toBe(true);
    expect(screen.getByText('Đã mở 0 / 9 thiệp')).toBeTruthy();
  });

  it('can be kept for later without music, and does not greet again on reload or reopen', async () => {
    const hash = await linkTo(gift());
    await visit(hash);
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu vào Cây của Anh' }));
    expect(audioEngine.getSnapshot().playing).toBe(false);
    await new Promise((r) => setTimeout(r, 350));

    cleanup();
    await visit(); // reload: same session, hash already cleared
    expect([selectedTab()?.includes('Cây của Anh'), greeting()]).toEqual([true, null]);

    cleanup();
    await visit(hash);
    await waitFor(() => expect(location.hash).toBe(''));
    await new Promise((r) => setTimeout(r, 100));
    expect(greeting()).toBeNull();

    cleanup();
    sessionStorage.clear();
    await visit(); // a new visit starts on My Tree
    expect(selectedTab()).toContain('Cây của tôi');
    expect(screen.getByRole('tab', { name: /Cây của Anh/ })).toBeTruthy();
  });
});

describe('My Tree for someone who received a gift', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
  const save = () => new Promise((r) => setTimeout(r, 350));
  const emptyState = () => screen.queryByRole('heading', { name: 'Bạn chưa có cây của mình' });
  const myTree = async () => (await treeStorage.loadDraft('mine'))!.tree;
  const arrive = async (tree = gift()) => {
    await visit(await linkTo(tree));
    fireEvent.click(await screen.findByRole('button', { name: /Lưu vào Cây của/ }));
  };
  const expectNothingOfTheSenders = async () => {
    expect((await myTree()).cards).toEqual([]);
    expect((await myTree()).id).not.toBe(gift().id);
    for (const c of seedTree('vi').cards) expect(document.body.textContent).not.toContain(c.title);
    expect((await treeStorage.list()).filter((m) => m.role === 'mine')).toEqual([]);
  };

  it('lands on the gift tab, then shows an empty My Tree with a New Tree button', async () => {
    await arrive();
    expect(selectedTab()).toContain('Cây của Anh');
    tab(/Cây của tôi/);
    expect(emptyState()).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Tạo cây mới/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Xem các mẫu/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Trang trí cây|Sửa thiệp|Kho quà tặng|Chia sẻ/ })).toBeNull();
    await save();
    await expectNothingOfTheSenders();

    cleanup();
    await visit(); // still empty after a reload
    expect(emptyState()).toBeTruthy();
  });

  it('takes the untouched sample away from someone who had already visited before the link', async () => {
    await visit();
    await save();
    cleanup();
    await arrive();
    tab(/Cây của tôi/);
    expect(emptyState()).toBeTruthy();
    await save();
    await expectNothingOfTheSenders();
  });

  it('clears the sample left by an older version, which did not record where it came from', async () => {
    await treeStorage.saveDraft(seedTree('vi'), 'mine', true);
    await treeStorage.saveDraft(gift(), 'received');
    localStorage.setItem('merryconnect.v4.repaired', '1'); // or the unfiled gift is taken for a deleted one
    await new Promise<void>((resolve) => {
      const open = indexedDB.open('merryconnect');
      open.onsuccess = () => {
        const tx = open.result.transaction('draft', 'readwrite');
        const store = tx.objectStore('draft');
        const get = store.get('current');
        get.onsuccess = () => { const { auto: _, ...old } = get.result; store.put(old, 'current'); };
        tx.oncomplete = () => { open.result.close(); resolve(); };
      };
    });
    await visit();
    expect(emptyState()).toBeTruthy();
  });

  it('keeps a tree of the recipient’s own', async () => {
    const own = { ...seedTree('vi'), id: 'own', title: 'My own tree' };
    await treeStorage.saveDraft(own, 'mine');
    await arrive();
    tab(/Cây của tôi/);
    expect(emptyState()).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'My own tree' })).toBeTruthy();
    await save();
    expect((await myTree()).id).toBe('own');
  });

  it('starts a blank tree from the empty state', async () => {
    await arrive();
    tab(/Cây của tôi/);
    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: /Tạo cây mới/ }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Trang trí cây' })).toBeTruthy());
    expect(emptyState()).toBeNull();
    await save();
    cleanup();
    await visit();
    expect(emptyState()).toBeNull();
  });

  it('starts from a template through the shortcut', async () => {
    await arrive();
    tab(/Cây của tôi/);
    click(/Xem các mẫu/);
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Mẫu cây' })).getByRole('button', { name: /Kỷ niệm chuyến đi/ }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Trang trí cây' })).toBeTruthy());
    await save();
    expect((await myTree()).cards.length).toBeGreaterThan(0);
  });
});

describe('broken share link', () => {
  it.each(['#tree=not-a-real-tree', '#tree=abc%20def', '#tree=', `#tree=${'A'.repeat(MAX_LINK_DATA + 1)}`])(
    'shows a banner on My Tree (%#)', async (hash) => {
      await visit(hash);
      await screen.findByRole('alert');
      expect(selectedTab()).toContain('Cây của tôi');
      expect(greeting()).toBeNull();
      expect(screen.getByRole('button', { name: /Nhập file JSON/ })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Vào Cây của tôi' }));
      expect(screen.queryByRole('alert')).toBeNull();
    });

  it('falls back to a JSON file, which is greeted like a link', async () => {
    await visit('#tree=broken');
    await screen.findByRole('alert');
    const file = { text: async () => JSON.stringify(gift()) };
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    await screen.findByRole('dialog', { name: 'Bạn nhận được một cây thông Noel từ Anh' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says why', async () => {
    expect(await readShareHash('')).toBeNull();
    expect(await readShareHash('#tree=zzz')).toEqual({ error: 'damaged' });
    expect(await readShareHash(`#tree=${'A'.repeat(MAX_LINK_DATA + 1)}`)).toEqual({ error: 'too-large' });
    expect(await readShareHash(await linkTo({ ...gift(), version: 3 as 2 }))).toEqual({ error: 'newer' });
    expect(await readShareHash('#share=abc')).toEqual({ error: 'no-cloud' });
  });
});

describe('gift gallery', () => {
  const openGallery = () => fireEvent.click(screen.getByRole('button', { name: /Kho quà tặng/ }));
  const gallery = () => screen.getByRole('region', { name: 'Kho quà tặng' });
  const items = () => gallery().querySelectorAll('li');
  const chip = (name: RegExp) => within(gallery()).getByRole('button', { name });
  const arrive = async () => {
    await visit(await linkTo(gift()));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu vào Cây của Anh' }));
  };
  const leaks = () => gift().cards.filter((c) => [c.title, c.message].some((text) => document.body.textContent!.includes(text)));

  it('hides every unopened card of a gift and offers a way back to the tree', async () => {
    await arrive();
    openGallery();
    expect(items()).toHaveLength(0);
    expect(within(gallery()).getByText('Đã mở 0 / 9 thiệp')).toBeTruthy();
    expect(within(gallery()).getByText(/Chưa mở món quà nào/)).toBeTruthy();
    expect(leaks()).toEqual([]);
    fireEvent.click(within(gallery()).getByRole('button', { name: /Mở thiệp/ }));
    expect(screen.queryByRole('region', { name: 'Kho quà tặng' })).toBeNull();
    // the Open Cards panel, once the gallery has slid out of the way
    await waitFor(() => expect(screen.getByText('Đã mở 0 / 9 thiệp')).toBeTruthy());
  });

  it('adds a card as soon as it is opened on the tree, counts it, and keeps it after a reload', async () => {
    await arrive();
    openGallery();
    fireEvent.click(screen.getAllByRole('button', { name: /Bất ngờ từ Anh/ })[0]); // a tag on the tree
    fireEvent.keyDown(document.body, { key: 'Escape' });
    const first = gift().cards[0];
    await waitFor(() => expect(items()).toHaveLength(1));
    expect(within(gallery()).getByText(first.title)).toBeTruthy();
    expect(within(gallery()).getByText('Đã mở 1 / 9 thiệp')).toBeTruthy();
    expect(chip(/^Tất cả \(1\)$/)).toBeTruthy();
    expect(chip(/Kỷ niệm \(1\)$/)).toBeTruthy();
    expect(chip(/Lời chúc \(0\)$/)).toBeTruthy();
    expect(within(gallery()).queryByRole('button', { name: /Voucher|chốt/i })).toBeNull();
    expect(within(gallery()).queryByRole('button', { name: /Chưa mở \(/ })).toBeNull();
    expect(leaks().map((c) => c.id)).toEqual([first.id]);

    await new Promise((r) => setTimeout(r, 350)); // the autosave a real page would also run on closing
    cleanup();
    await visit();
    openGallery();
    expect(items()).toHaveLength(1);
    expect(within(gallery()).getByText('Đã mở 1 / 9 thiệp')).toBeTruthy();
  });

  it('shows every card of My Tree, opened or not', async () => {
    await visit();
    openGallery();
    expect(items()).toHaveLength(9);
    expect(chip(/^Tất cả \(9\)$/)).toBeTruthy();
    expect(chip(/Chưa mở \(9\)$/)).toBeTruthy();
    expect(within(gallery()).getByText(seedTree('vi').cards[0].message)).toBeTruthy();
  });
});

describe('deleting a tree', () => {
  const save = () => new Promise((r) => setTimeout(r, 350)); // the autosave a real page would also run on closing
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
  const arrive = async (tree: Tree) => {
    if (document.body.childElementCount) cleanup();
    await visit(await linkTo(tree));
    fireEvent.click(await screen.findByRole('button', { name: /Lưu vào Cây của/ }));
    await save();
  };
  const remove = async (title: string, list = 'Quà đã nhận') => {
    click(new RegExp(list));
    fireEvent.click(await screen.findByRole('button', { name: `Xóa ${title}` }));
    await save();
  };
  const expectNoGift = () => {
    expect(screen.getByText('Chưa có món quà nào')).toBeTruthy();
    expect(selectedTab()).toContain('Cây tặng');
    expect(document.querySelector('[aria-label*="chưa mở"]')).toBeNull();
    expect(screen.queryByRole('region', { name: /Kho quà tặng|Quà đã nhận/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Kho quà tặng/ })).toBeNull();
    expect(document.body.textContent).not.toContain(gift().title);
    expect(document.body.textContent).not.toContain(gift().cards[0].title);
  };
  beforeAll(() => vi.stubGlobal('confirm', () => true));

  it('clears the gift on screen at once, and switching tabs or reloading does not bring it back', async () => {
    await arrive(gift());
    fireEvent.click(screen.getAllByRole('button', { name: /Bất ngờ từ Anh/ })[0]);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await save();
    await remove(gift().title);
    await screen.findByText('Chưa có món quà nào');
    expectNoGift();

    tab(/Cây của tôi/);
    tab(/Cây tặng/);
    expectNoGift();

    cleanup();
    await visit(); // reload in the same session
    expectNoGift();
    expect(await treeStorage.loadDraft('received')).toBeNull();
    expect((await treeStorage.list()).filter((m) => m.role === 'received')).toEqual([]);
    expect(Object.keys(JSON.parse(localStorage.getItem('merryconnect.v1.progress')!))).not.toContain('in:gift');
  });

  it('drops a gift left on screen by a delete made before this fix', async () => {
    await arrive(gift());
    await treeStorage.remove('gift', 'received'); // all the old delete button did
    localStorage.removeItem('merryconnect.v4.repaired');
    cleanup();
    await visit();
    expectNoGift();
    expect(await treeStorage.loadDraft('received')).toBeNull();
  });

  it('can delete the gift from the partner tab itself', async () => {
    await arrive(gift());
    click(/Xóa món quà/);
    await screen.findByText('Chưa có món quà nào');
    expectNoGift();
    await save();
    cleanup();
    await visit();
    expectNoGift();
    expect((await treeStorage.list()).filter((m) => m.role === 'received')).toEqual([]);
  });

  it('moves on to another received gift when there is one', async () => {
    await arrive({ ...gift(), id: 'older', title: 'Older gift' });
    await arrive(gift());
    await remove(gift().title);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Older gift' })).toBeTruthy());
    cleanup();
    await visit();
    expect(screen.getByRole('heading', { level: 2, name: 'Older gift' })).toBeTruthy();
    expect((await treeStorage.list()).filter((m) => m.role === 'received').map((m) => m.id)).toEqual(['older']);
  });

  it('leaves the gift alone when the deleted gift is not the one on screen', async () => {
    await arrive({ ...gift(), id: 'older', title: 'Older gift' });
    await arrive(gift());
    await remove('Older gift');
    expect(screen.getByRole('heading', { level: 2, name: gift().title })).toBeTruthy();
  });

  it('also takes a deleted tree off My Tree, without touching a gift with the same id', async () => {
    await arrive({ ...gift(), id: 'same' });
    tab(/Cây của tôi/);
    fireEvent.click(screen.getAllByRole('button', { name: '＋ Tạo cây mới' })[0]); // a gift recipient starts with none
    await screen.findByRole('region', { name: 'Trang trí cây' });
    click(/Lưu vào Cây đã lưu/);
    await save();
    const mine = (await treeStorage.loadDraft('mine'))!.tree;
    await remove(mine.title, '^Cây đã lưu$');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Cây mới của mình' })).toBeTruthy());
    cleanup();
    await visit();
    expect((await treeStorage.loadDraft('mine'))!.tree.id).not.toBe(mine.id);
    expect((await treeStorage.list()).filter((m) => m.role === 'mine')).toEqual([]);
    expect((await treeStorage.loadDraft('received'))!.tree.id).toBe('same');
  });
});

describe('template actions', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const mine = async () => (await treeStorage.loadDraft('mine'))!.tree;
  const saveDraft = () => new Promise((r) => setTimeout(r, 350));
  const openBuild = async () => {
    await visit();
    click(/Trang trí cây/);
    click(/Kỷ niệm chuyến đi/);
  };
  const dialog = () => screen.queryByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });

  it('applies only the style and keeps every card', async () => {
    await openBuild();
    await saveDraft();
    const before = await mine();
    click(/Áp dụng lên cây hiện tại/);
    await saveDraft();
    const after = await mine();
    expect([after.id, after.style, after.lights]).toEqual([before.id, 'wood', 'amber']);
    expect(after.cards).toEqual(before.cards);
    expect(screen.queryByRole('checkbox', { name: /Giữ thiệp/ })).toBeNull();
  });

  it('creates from the untouched sample without asking', async () => {
    await openBuild();
    click(/Tạo cây mới từ mẫu này/);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Cây mới của mình' })).toBeTruthy());
    expect(dialog()).toBeNull();
  });

  it('asks first when there are unsaved changes, and keeps the old tree', async () => {
    await openBuild();
    click(/Áp dụng lên cây hiện tại/);
    await saveDraft();
    const old = await mine();
    click(/Tạo cây mới từ mẫu này/);
    const ask = await screen.findByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Hủy' }));
    expect(dialog()).toBeNull();
    await saveDraft();
    expect((await mine()).id).toBe(old.id);

    click(/Tạo cây mới từ mẫu này/);
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu và tạo cây mới' }));
    await waitFor(async () => expect((await mine()).id).not.toBe(old.id));
    expect((await treeStorage.get(old.id))?.tree.cards).toEqual(old.cards);
  });

  it('generates a template with AI, previews it and saves it', async () => {
    await visit();
    click(/Trang trí cây/);
    const real = globalThis.fetch;
    const fake = vi.fn(async () => new Response(JSON.stringify({ name: 'Đêm trăng', silhouette: 'slim', foliageColor: '#112233', provider: 'gemini' })));
    vi.stubGlobal('fetch', fake);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tạo mẫu bằng AI' }), { target: { value: 'trăng' } });
    click('✨ Tạo mẫu');
    const preview = within(await screen.findByRole('region', { name: 'Mẫu vừa tạo' }));
    expect(preview.getByText(/Gemini/)).toBeTruthy();
    fireEvent.click(preview.getByRole('button', { name: /Lưu vào mẫu của tôi/ }));
    expect(screen.getByRole('heading', { name: 'Mẫu của tôi' })).toBeTruthy();
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await saveDraft();
    expect([(await mine()).style, (await mine()).colors?.foliage]).toEqual(['slim', '#112233']);
    vi.stubGlobal('fetch', real);
  });

  it('previews generated card types, then hangs their cards on the tree', async () => {
    const reply = {
      name: 'Hextech', provider: 'gemini',
      customCardTypes: [{ id: 'yasuo', label: 'Yasuo', emoji: '🌪️', color: '#0ac8b9' }, { id: 'lux', label: 'Lux', emoji: '✨', color: '#c89b3c' }],
      cards: [{ typeId: 'yasuo', title: 'Gió', message: 'Hasagi', from: 'Yasuo' }, { typeId: 'lux', title: 'Sáng', message: 'Toả sáng', from: 'Lux' }],
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(reply))));
    await visit();
    click(/Trang trí cây/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tạo mẫu bằng AI' }), { target: { value: 'lmht' } });
    click('✨ Tạo mẫu');
    const preview = within(await screen.findByRole('region', { name: 'Mẫu vừa tạo' }));
    expect(within(preview.getByRole('list', { name: 'Loại thiệp mới' })).getAllByRole('listitem')).toHaveLength(2);
    expect(within(preview.getByRole('list', { name: 'Thiệp' })).getAllByRole('listitem')).toHaveLength(2);
    const before = seedTree('vi').cards.length;
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await saveDraft();
    const tree = await mine();
    expect(tree.cards).toHaveLength(before + 2);
    expect(tree.cardTypes.map((x) => x.name)).toEqual(['Yasuo', 'Lux']);
    expect(tree.cards.slice(-2).map((c) => c.category)).toEqual(tree.cardTypes.map((x) => x.id));
  });

  it('previews generated gift boxes, then puts them under the tree', async () => {
    const reply = { name: 'Tim', provider: 'gemini', giftBoxes: [{ surpriseType: 'heart', label: 'Một cái ôm' }] };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(reply))));
    await visit();
    click(/Trang trí cây/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tạo mẫu bằng AI' }), { target: { value: 'hộp quà trái tim' } });
    click('✨ Tạo mẫu');
    const preview = within(await screen.findByRole('region', { name: 'Mẫu vừa tạo' }));
    expect(within(preview.getByRole('list', { name: 'Hộp quà' })).getByRole('listitem').textContent).toBe('❤️ Trái tim · Một cái ôm');
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await saveDraft();
    const tree = await mine();
    expect(tree.decor).toContain('gifts');
    expect(tree.gifts).toEqual([{ slot: 0, surprise: 'heart', label: 'Một cái ôm' }]);
  });

  const keep = () => screen.getByRole('radio', { name: 'Giữ thiệp hiện tại' }) as HTMLInputElement;
  const replace = () => screen.getByRole('radio', { name: 'Xóa thiệp cũ & dùng thiệp mới' }) as HTMLInputElement;
  const progress = async () => JSON.parse(localStorage.getItem('merryconnect.v1.progress')!)[(await mine()).id];
  /** A tree with its own card type, one card of it, and state on its cards. */
  const used = async () => {
    const tree = seedTree('vi');
    tree.cardTypes = [{ id: 'old-type', name: 'Cũ', color: '#112233', icon: '🌙' }];
    tree.cards[0].category = 'old-type';
    await treeStorage.saveDraft(tree, 'mine');
    localStorage.setItem('merryconnect.v1.progress', JSON.stringify({
      [tree.id]: { opened: ['lh-m1', 'lh-w1'], rsvp: { 'lh-w1': { status: 'accepted', at: 'x' } }, gifts: [0] },
      'received:gift': { opened: ['lh-m1'], rsvp: {} },
    }));
    return tree;
  };
  const generate = async (reply: object) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ provider: 'gemini', ...reply }))));
    await visit();
    click(/Trang trí cây/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tạo mẫu bằng AI' }), { target: { value: 'lmht' } });
    click('✨ Tạo mẫu');
    return within(await screen.findByRole('region', { name: 'Mẫu vừa tạo' }));
  };
  const themed = {
    name: 'Hextech',
    customCardTypes: [{ id: 'yasuo', label: 'Yasuo', emoji: '🌪️', color: '#0ac8b9' }],
    cards: [{ typeId: 'yasuo', title: 'Gió', message: 'Hasagi', from: 'Yasuo' }],
  };

  it('keeps the existing cards by default, and applying twice adds nothing', async () => {
    const before = await used();
    const preview = await generate(themed);
    expect(keep().checked).toBe(true);
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await saveDraft();
    const after = await mine();
    expect(after.cards.slice(0, -1)).toEqual(before.cards);
    expect(after.cards.at(-1)!.title).toBe('Gió');
    expect(after.cardTypes.map((x) => x.name)).toEqual(['Cũ', 'Yasuo']);
    expect((await progress()).opened).toEqual(['lh-m1', 'lh-w1']);
  });

  it('replaces cards, card types and their state once confirmed, leaving a received gift alone', async () => {
    const before = await used();
    const preview = await generate(themed);
    const ask = vi.fn(() => false);
    vi.stubGlobal('confirm', ask);
    fireEvent.click(replace());
    expect(screen.getByText(new RegExp(`Xóa ${before.cards.length} thiệp và 1 loại thiệp`))).toBeTruthy();

    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await saveDraft();
    expect((await mine()).cards).toEqual(before.cards);

    ask.mockReturnValue(true);
    fireEvent.click(preview.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    expect(keep().checked).toBe(true);
    await saveDraft();
    const after = await mine();
    expect(after.cards.map((c) => c.title)).toEqual(['Gió']);
    expect(after.cardTypes.map((x) => x.name)).toEqual(['Yasuo']);
    expect(after.cards[0].category).toBe(after.cardTypes[0].id);
    expect(await progress()).toEqual({ opened: [], rsvp: {}, gifts: [] });
    expect(JSON.parse(localStorage.getItem('merryconnect.v1.progress')!)['received:gift'].opened).toEqual(['lh-m1']);
  });

  it('replaces with the starter cards of a built-in template', async () => {
    await used();
    await openBuild();
    vi.stubGlobal('confirm', () => true);
    fireEvent.click(replace());
    click(/Áp dụng lên cây hiện tại/);
    await saveDraft();
    const after = await mine();
    expect(after.cards).toHaveLength(4);
    expect(after.cards.every((c) => c.placeholder)).toBe(true);
    expect([after.cardTypes, after.decor]).toEqual([[], ['baubles']]);
  });

  it('explains missing API keys', async () => {
    await visit();
    click(/Trang trí cây/);
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"no_keys"}', { status: 503 })));
    fireEvent.change(screen.getByRole('textbox', { name: 'Tạo mẫu bằng AI' }), { target: { value: 'x' } });
    click('✨ Tạo mẫu');
    expect((await screen.findByRole('alert')).textContent).toContain('Chưa cấu hình AI');
    vi.stubGlobal('fetch', real);
  });
});

describe('background music', () => {
  it('streams the holiday jazz file by default without autoplaying it', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    await visit();
    const el = audioEngine.media();
    expect([el.getAttribute('src'), el.preload, el.loop, el.playsInline]).toEqual([DEFAULT_TRACK, 'none', true, true]);
    expect(document.body.contains(el)).toBe(true);
    expect(screen.getByText(DEFAULT_TRACK_NAME)).toBeTruthy();
    expect(play).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Phát nhạc' })); });
    expect(play).toHaveBeenCalled();
    play.mockRestore();
  });

  it('toggles the video backdrop and remembers audio preferences', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    const layer = audioEngine.media().closest('[aria-hidden]')!;
    expect(layer.className).toContain('hidden ');
    fireEvent.click(screen.getByRole('button', { name: 'Video nền ấm cúng' }));
    expect(layer.className.split(' ')).not.toContain('hidden');
    act(() => audioEngine.set({ volume: 0.3, muted: true }));
    expect(JSON.parse(localStorage.getItem('merryconnect.v1.audio')!)).toEqual({ volume: 0.3, muted: true, backdrop: true });
    act(() => audioEngine.set({ muted: false, backdrop: false }));
  });

  it('lives in Settings, which stays in step with the playback bar', async () => {
    await visit();
    expect(screen.queryByRole('button', { name: /Âm nhạc & Không gian/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    const panel = within(screen.getByRole('dialog', { name: 'Cài đặt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tắt tiếng' })); // the bar
    expect((panel.getByRole('checkbox', { name: 'Tắt tiếng' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(panel.getByRole('slider', { name: /Âm lượng/ }), { target: { value: '0.5' } });
    expect(screen.getByRole('button', { name: 'Tắt tiếng' }).getAttribute('aria-pressed')).toBe('false');
    await act(async () => { fireEvent.click(panel.getByRole('button', { name: /Phát$/ })); });
    expect(screen.getByRole('button', { name: 'Tạm dừng nhạc' })).toBeTruthy(); // the bar
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is reachable from an empty received tab and in English', async () => {
    await visit();
    fireEvent.click(screen.getByRole('tab', { name: /Cây tặng/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));
    expect(screen.getByRole('tab', { name: /Received Tree/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
  });

  it('falls back to the synthesised music when the file cannot be loaded', async () => {
    await visit();
    act(() => { audioEngine.media().dispatchEvent(new Event('error')); });
    expect([audioEngine.getSnapshot().trackUrl, audioEngine.getSnapshot().error]).toEqual(['', 'track']);
    expect(screen.getByText('Holiday Acoustics')).toBeTruthy();
    act(() => audioEngine.set({ trackUrl: DEFAULT_TRACK, trackName: DEFAULT_TRACK_NAME, error: '' }));
  });
});

describe('custom card types and colours', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const draft = async () => { await new Promise((r) => setTimeout(r, 350)); return (await treeStorage.loadDraft('mine'))!.tree; };
  beforeAll(() => vi.stubGlobal('confirm', () => true));

  it('creates a type, uses it on a card, filters and counts it, then deletes it keeping the card', async () => {
    await visit();
    addCard();
    click(/Tạo loại thiệp mới/);
    fireEvent.change(screen.getByLabelText('Tên loại thiệp'), { target: { value: 'Bí mật' } });
    click('🤫');
    fireEvent.change(screen.getByLabelText('Màu nhấn: mã màu'), { target: { value: '#12ab34' } });
    click('Lưu loại thiệp');
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Chuyện thầm kín' } });
    click('Treo lên cây');
    click(/Kho quà tặng/);
    click('🤫 Bí mật (1)');
    expect(screen.getByRole('region', { name: 'Kho quà tặng' }).querySelectorAll('li')).toHaveLength(1);
    const saved = await draft();
    expect(saved.cardTypes).toMatchObject([{ name: 'Bí mật', icon: '🤫', color: '#12ab34' }]);
    expect(saved.cards.at(-1)!.category).toBe(saved.cardTypes[0].id);

    click('Sửa thiệp');
    fireEvent.click(screen.getByRole('tab', { name: /Loại thiệp/ }));
    click('Xóa loại Bí mật');
    click('Chuyển thiệp và xóa');
    const after = await draft();
    expect([after.cardTypes, after.cards.at(-1)!.category, after.cards.length]).toEqual([[], 'wish', 10]);
  });

  it('changes colours and topper live and keeps them after a reload', async () => {
    await visit();
    click(/Trang trí cây/);
    fireEvent.click(screen.getByText('🎨 Cây đèn & trang trí'));
    fireEvent.change(screen.getByLabelText('Màu đèn: mã màu'), { target: { value: 'ff0000' } });
    fireEvent.change(screen.getByLabelText('Màu lá / tông cây: sắc màu'), { target: { value: '240' } });
    click('Thiên thần');
    expect(screen.getByRole('button', { name: 'Đỉnh cây: Thiên thần' })).toBeTruthy(); // 2D tree
    const saved = await draft();
    expect([saved.topper, saved.colors?.lights]).toEqual(['angel', '#ff0000']);
    expect(saved.colors?.foliage).toMatch(/^#[0-9a-f]{6}$/);
    cleanup();
    await visit();
    expect((await draft()).colors).toEqual(saved.colors);
    click(/Trang trí cây/);
    fireEvent.click(screen.getByText('🎨 Cây đèn & trang trí'));
    click('Vàng ấm'); // a preset replaces the hand-picked colour
    expect((await draft()).colors).toEqual({ foliage: saved.colors!.foliage });
  });
});

describe('card management sub-tabs', () => {
  const sub = (name: RegExp) => within(screen.getByRole('tablist', { name: 'Quản lý thiệp' })).getByRole('tab', { name });
  const open = async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Sửa thiệp' }));
  };
  const typeList = () => screen.queryByRole('list', { name: 'Loại thiệp' });
  const cardList = () => screen.queryByRole('list', { name: 'Thiệp trên cây' });

  it('shows cards or types, never both, and remembers the choice after editing', async () => {
    await open();
    expect([!!cardList(), !!typeList()]).toEqual([true, false]);
    fireEvent.click(sub(/Loại thiệp/));
    expect([!!cardList(), !!typeList()]).toEqual([false, true]);
    expect(sub(/Loại thiệp/).getAttribute('aria-selected')).toBe('true');
    expect(within(typeList()!).getByText('6 thiệp')).toBeTruthy(); // the sample's wishes
    fireEvent.click(sub(/Thiệp trên cây/));
    fireEvent.click(within(cardList()!).getAllByRole('button', { expanded: false })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(!!cardList()).toBe(true);
  });

  it('labels both sub-tabs in English too', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));
    expect(screen.getByRole('region', { name: 'Edit Cards' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Cards on Tree/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Card Types/ })).toBeTruthy();
  });
});

describe('creating a card', () => {
  it('saves title, message, custom type and photo, with nothing about audio', async () => {
    await visit();
    addCard();
    expect(screen.queryByText(/Ghi âm|âm thanh/)).toBeNull();
    expect(document.querySelector('audio, input[accept^="audio"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tạo loại thiệp mới/ }));
    fireEvent.change(screen.getByLabelText('Tên loại thiệp'), { target: { value: 'Bí mật' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu loại/ }));
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Mới' } });
    fireEvent.change(screen.getByLabelText('Điều muốn nói'), { target: { value: 'Chúc vui' } });
    const link = screen.getByLabelText('Link ảnh');
    fireEvent.change(link, { target: { value: 'https://example.com/a.jpg' } });
    fireEvent.blur(link);
    fireEvent.click(screen.getByRole('button', { name: 'Treo lên cây' }));
    await new Promise((r) => setTimeout(r, 350));
    const tree = (await treeStorage.loadDraft('mine'))!.tree;
    const card = tree.cards.at(-1)!;
    expect(card).toMatchObject({ title: 'Mới', message: 'Chúc vui', image: 'https://example.com/a.jpg', category: tree.cardTypes[0].id });
    expect(Object.keys(card).filter((k) => /audio|duration/i.test(k))).toEqual([]);
  });
});

describe('card photos for the recipient', () => {
  const pixel = 'data:image/png;base64,iVBORw0KGgo=';
  const huge = () => {
    let s = '';
    for (let i = 0; i < 6; i++) s += String.fromCharCode(...crypto.getRandomValues(new Uint8Array(60_000)));
    return `data:image/jpeg;base64,${btoa(s)}`;
  };
  const withPhoto = (image: string): Tree => ({ ...gift(), cards: [{ ...gift().cards[0], shape: 'star', image }] });
  const openCard = async (tree: Tree) => {
    await visit(await linkTo(tree));
    await openGift();
    fireEvent.click(document.querySelector('button[data-state]')!);
    return within(screen.getByRole('dialog', { name: tree.cards[0].title }));
  };

  it('takes an uploaded file through the share dialog to the recipient', async () => {
    // jsdom cannot decode images; the upload only needs their size to keep the original
    const real = globalThis.createImageBitmap;
    vi.stubGlobal('createImageBitmap', async () => ({ width: 640, height: 480, close() {} }));
    await visit();
    addCard();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Ảnh mới' } });
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'p.jpg', { type: 'image/jpeg' });
    fireEvent.change(document.querySelector('input[type=file][accept^="image"]')!, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('form img')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Treo lên cây' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    const input = await screen.findByLabelText('Link', { selector: 'input' });
    const sent = await readShareHash(new URL((input as HTMLInputElement).value).hash);

    const card = (sent as { tree: Tree }).tree.cards.at(-1)!;
    expect(card).toMatchObject({ title: 'Ảnh mới', image: 'data:image/jpeg;base64,/9j/2Q==' });
    expect(JSON.stringify(sent)).not.toContain('blob:');
    vi.stubGlobal('createImageBitmap', real);
  });

  it('shows a photo that came inside the link, with a loading state', async () => {
    const card = await openCard(withPhoto(pixel));
    const img = card.getByRole('img');
    expect(img.getAttribute('src')).toBe(pixel);
    expect(card.getByRole('status').textContent).toContain('Đang tải ảnh');
    fireEvent.load(img);
    expect(card.queryByRole('status')).toBeNull();
  });

  it('replaces a photo that cannot load with a message, not a broken image', async () => {
    const card = await openCard(withPhoto('https://example.com/gone.jpg'));
    fireEvent.error(card.getByRole('img'));
    expect(card.queryByRole('img')).toBeNull();
    expect(card.getByRole('alert').textContent).toContain('Không tải được ảnh');
  });

  it('says why a photo is missing when it was too large for the link', async () => {
    const card = await openCard(withPhoto(huge()));
    expect(card.queryByRole('img')).toBeNull();
    expect(card.getByText(/không gửi kèm link được.*file JSON/)).toBeTruthy();
  });

  it('offers a link to send, and no co-editing, JSON file or save', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Tạo & chia sẻ cây' }));
    await dialog.findByRole('textbox', { name: 'Link' });
    expect(dialog.queryByRole('button', { name: /JSON|Cây đã lưu|chỉnh sửa|Xem & mở/ })).toBeNull();
    expect(dialog.queryByText(/Người nhận được phép/)).toBeNull();
  });

  it('warns the sender, with no upload storage, before the link goes out', async () => {
    await treeStorage.saveDraft({ ...withPhoto(huge()), id: 'own' }, 'mine');
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Tạo & chia sẻ cây' }));
    expect((await dialog.findByText(/1 ảnh không nhét vừa link/)).textContent).toMatch(/chưa cấu hình nơi lưu ảnh.*file JSON.*độ phân giải/);
    expect(dialog.queryByRole('button', { name: /Link ngắn/ })).toBeNull();
  });
});

describe('reading cards', () => {
  const small = (): Tree => ({ ...gift(), cards: gift().cards.slice(0, 3) });
  const tags = () => [...document.querySelectorAll<HTMLButtonElement>('button[data-state]')];
  const states = () => tags().map((x) => x.dataset.state);
  const card = (title: string) => screen.queryByRole('dialog', { name: title });
  const finale = () => screen.queryByRole('dialog', { name: 'Bất ngờ cuối cùng' });
  const close = () => fireEvent.keyDown(document.body, { key: 'Escape' });
  const arrive = async () => {
    await visit(await linkTo(small()));
    await openGift();
  };
  const noStepping = () => expect(screen.queryByRole('button', { name: /Thiệp trước|Thiệp sau|Trước|Sau →/ })).toBeNull();

  it('has no previous or next stepping, by button or arrow key', async () => {
    await arrive();
    noStepping();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(tags()[0]);
    noStepping();
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(card(small().cards[0].title)).toBeTruthy();
    expect(card(small().cards[1].title)).toBeNull();
  });

  it('dims an opened card, keeps the others glowing, and lets it be read again', async () => {
    await arrive();
    expect(states()).toEqual(['unopened', 'unopened', 'unopened']);
    expect(tags().every((x) => x.classList.contains('card-unopened'))).toBe(true);
    fireEvent.click(tags()[1]);
    close();
    expect(states()).toEqual(['unopened', 'opened', 'unopened']);
    expect(tags()[1].classList.contains('card-opened')).toBe(true);
    expect(tags()[1].classList.contains('card-unopened')).toBe(false);
    fireEvent.click(tags()[1]);
    expect(card(small().cards[1].title)).toBeTruthy();
  });

  it('keeps a read card dimmed after a reload and after the same link is opened again', async () => {
    await arrive();
    fireEvent.click(tags()[1]);
    close();
    for (const hash of ['', await linkTo(small())]) {
      await new Promise((r) => setTimeout(r, 350)); // the autosave a real page would also run on closing
      cleanup();
      await visit(hash);
      if (!hash) fireEvent.click(workspaceTabs().getByRole('tab', { name: /Cây của Anh/ }));
      expect(states()).toEqual(['unopened', 'opened', 'unopened']);
    }
  });

  it('dims a read card of My Tree without touching the same card in a received gift', async () => {
    await visit();
    fireEvent.click(tags()[0]);
    close();
    expect(states()[0]).toBe('opened');
    // saved, so that the arriving gift does not clear away the untouched sample
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào Cây đã lưu' }));
    // the same tree, with the same card ids, arriving as a gift has its own read state
    await new Promise((r) => setTimeout(r, 350));
    cleanup();
    await visit(await linkTo(seedTree('vi')));
    await waitFor(() => expect(selectedTab()).not.toContain('Cây của tôi'));
    expect(states().every((x) => x === 'unopened')).toBe(true);
    fireEvent.click(workspaceTabs().getByRole('tab', { name: /Cây của tôi/ }));
    expect(states()[0]).toBe('opened');
  });

  it('ends on a summary of every card, from which any card can be read again', async () => {
    await arrive();
    expect(screen.queryByRole('button', { name: /Tổng kết/ })).toBeNull();
    for (let i = 0; i < 3; i++) {
      expect(finale()).toBeNull();
      fireEvent.click(tags()[i]);
      close();
    }
    const list = () => within(finale()!).getByRole('list', { name: 'Tất cả thiệp' });
    const picks = () => within(list()).getAllByRole('button');
    expect(picks()).toHaveLength(3);
    small().cards.forEach((c, i) => expect(picks()[i].textContent).toContain(c.title));
    expect(picks()[0].textContent).toContain('Kỷ niệm');
    expect(finale()!.querySelectorAll('.topper-aura, .topper-spark').length).toBeGreaterThan(1);

    for (const i of [2, 0]) {
      fireEvent.click(picks()[i]);
      expect(finale()).toBeNull();
      expect(card(small().cards[i].title)).toBeTruthy();
      close();
      expect(picks()).toHaveLength(3); // back on the summary
    }
    close();
    expect(finale()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tổng kết/ }));
    expect(picks()).toHaveLength(3);
  });
});

describe('built-in music only', () => {
  it('offers no upload or URL for a track of your own', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    const panel = within(screen.getByRole('dialog', { name: 'Cài đặt' }));
    // the only file picker here is the JSON backup one
    expect(document.querySelector('input[type=url], input[type=file]:not([accept*="json"])')).toBeNull();
    expect(panel.queryByRole('textbox')).toBeNull();
    expect(panel.getByRole('button', { name: /Jazz Giáng sinh/ })).toBeTruthy();
    fireEvent.click(panel.getByRole('button', { name: /Nhạc tổng hợp/ }));
    expect(audioEngine.getSnapshot().trackUrl).toBe('');
    fireEvent.click(panel.getByRole('button', { name: /Jazz Giáng sinh/ }));
    expect(audioEngine.getSnapshot().trackUrl).toBe(DEFAULT_TRACK);
  });
  it('has no webhook or email notification setup on a tree', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    expect(screen.queryByText(/Webhook|EmailJS|Thông báo cho cây này/)).toBeNull();
  });
});

describe('New Tree button', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const saveDraft = () => new Promise((r) => setTimeout(r, 350));
  const mine = async () => (await treeStorage.loadDraft('mine'))!.tree;
  const newTree = () => click('＋ Tạo cây mới');
  const dialog = () => screen.queryByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });
  const created = () => screen.findByRole('heading', { level: 2, name: 'Cây mới của mình' });
  /** Turns the sample into a tree of your own with changes that are not in My Trees. */
  const edited = async () => {
    await visit();
    addCard();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Unsaved' } });
    click('Treo lên cây');
    await saveDraft();
    return mine();
  };

  it('starts a blank tree from the untouched sample without asking, and does not ask for the blank one either', async () => {
    await visit();
    newTree();
    await created();
    expect(dialog()).toBeNull();
    expect(screen.getByRole('region', { name: 'Trang trí cây' })).toBeTruthy();
    await saveDraft();
    const first = await mine();
    expect(first.cards).toEqual([]);
    newTree();
    await waitFor(async () => expect((await mine()).id).not.toBe(first.id));
    expect(dialog()).toBeNull();
  });

  it('can be cancelled, leaving the tree as it was', async () => {
    const old = await edited();
    newTree();
    const ask = await screen.findByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Hủy' }));
    expect(dialog()).toBeNull();
    await saveDraft();
    expect(await mine()).toEqual(old);
  });

  it('saves the current tree to My Trees first', async () => {
    const old = await edited();
    newTree();
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu và tạo cây mới' }));
    await created();
    expect((await treeStorage.get(old.id))?.tree.cards).toEqual(old.cards);
  });

  it('can drop the changes instead', async () => {
    const old = await edited();
    newTree();
    fireEvent.click(await screen.findByRole('button', { name: /Tạo mà không lưu/ }));
    await created();
    expect(await treeStorage.get(old.id)).toBeNull();
  });

  it('is not offered on the partner tab', async () => {
    await visit(await linkTo(gift()));
    await screen.findByRole('dialog', { name: 'Bạn nhận được một cây thông Noel từ Anh' });
    expect(screen.queryByRole('button', { name: '＋ Tạo cây mới' })).toBeNull();
  });

  it('is labelled in English too', async () => {
    await visit();
    click('Chuyển sang tiếng Anh');
    expect(screen.getByRole('button', { name: '＋ New Tree' })).toBeTruthy();
  });
});

describe('unified card form', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

  it('is the only place to write a card, and returns to Cards on Tree', async () => {
    await visit();
    expect(screen.queryByRole('button', { name: /Gửi lời chúc|Treo thiệp|Gửi thiệp mời/ })).toBeNull();
    expect(screen.queryByText(/Lời chúc tương tác|Thiệp gần đây/)).toBeNull();

    addCard('+ 💜 Thiệp mời');
    expect(screen.getByRole('region', { name: 'Sửa thiệp' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Thiệp mới' })).toBeTruthy();
    expect(screen.getByLabelText('Địa điểm')).toBeTruthy(); // the chosen type is preselected
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Đi chơi' } });
    fireEvent.change(screen.getByLabelText('Lời nhắn'), { target: { value: 'Tối nay nha' } });
    click('Treo lên cây');
    expect(within(screen.getByRole('list', { name: 'Thiệp trên cây' })).getByRole('button', { name: /Đi chơi/, expanded: true })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 350));
    expect((await treeStorage.loadDraft('mine'))!.tree.cards.at(-1)).toMatchObject({ category: 'invite', title: 'Đi chơi', message: 'Tối nay nha' });
  });

  it('closes on cancel without adding anything', async () => {
    await visit();
    addCard();
    click('Hủy');
    expect(screen.getByRole('list', { name: 'Thiệp trên cây' }).querySelectorAll('li')).toHaveLength(9);
  });
});

describe('backup and reset in Settings', () => {
  const settings = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    return within(screen.getByRole('dialog', { name: 'Cài đặt' }));
  };
  const upload = (text: string) => {
    const file = new File([text], 'backup.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => text });
    fireEvent.change(screen.getByTestId('backup-file'), { target: { files: [file] } });
  };
  const titles = async () => (await treeStorage.list()).map((m) => m.title);
  const saveNamed = async (id: string, title: string) => treeStorage.save({ ...seedTree('vi'), id, title }, 'mine');
  const settle = () => new Promise((r) => setTimeout(r, 400));

  it('exports a file that can be imported again', async () => {
    let blob: Blob | undefined;
    let name = '';
    URL.createObjectURL = (b) => { blob = b as Blob; return 'blob:x'; };
    URL.revokeObjectURL = () => {};
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    await saveNamed('a', 'Cây A');
    await visit();
    const panel = settings();
    fireEvent.click(panel.getByRole('button', { name: /Xuất bản sao lưu/ }));
    await panel.findByText(/Đã tạo bản sao lưu gồm 1 cây/);
    expect(name).toMatch(/^merryconnect-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const text = await blob!.text();
    upload(text);
    fireEvent.click(await panel.findByRole('button', { name: 'Thêm vào cây hiện có' }));
    await panel.findByText('Mọi cây trong bản sao lưu đã có sẵn.');
    expect(await titles()).toEqual(['Cây A']);
    click.mockRestore();
  });

  it('refuses a corrupt file and leaves the trees alone', async () => {
    await saveNamed('a', 'Cây A');
    await visit();
    const panel = settings();
    upload('{"app":"merryconnect", "trees": [');
    expect((await panel.findByRole('alert')).textContent).toContain('file không phải JSON hợp lệ');
    expect(panel.queryByRole('button', { name: 'Thêm vào cây hiện có' })).toBeNull();
    expect(await titles()).toEqual(['Cây A']);
  });

  it('replaces only after a second confirmation, and the old tree does not come back', async () => {
    await saveNamed('a', 'Cây cũ');
    await visit();
    const panel = settings();
    upload(JSON.stringify({ ...seedTree('vi'), id: 'b', title: 'Cây mới' }));
    fireEvent.click(await panel.findByRole('button', { name: 'Thay thế cây hiện có…' }));
    expect(await titles()).toEqual(['Cây cũ']);
    fireEvent.click(panel.getByRole('button', { name: 'Đồng ý, thay thế toàn bộ' }));
    await panel.findByText(/Đã khôi phục 1 cây/);
    await settle();
    expect(await titles()).toEqual(['Cây mới']);
    expect((await treeStorage.loadDraft('mine'))?.tree.id).toBe('b');
    expect(screen.getByRole('heading', { level: 2, name: 'Cây mới' })).toBeTruthy();
  });

  it('resets after typing the word, keeps preferences, and the app still works', async () => {
    localStorage.setItem('merryconnect.v1.tree', JSON.stringify(seedTree('vi')));
    localStorage.setItem('merryconnect.v1.audio', '{"volume":0.2}');
    await saveNamed('a', 'Cây A');
    await visit(await linkTo(gift()));
    fireEvent.click(await screen.findByRole('button', { name: /^Lưu vào Cây của/ }));
    const panel = settings();
    fireEvent.click(panel.getByRole('button', { name: /Đặt lại dữ liệu/ }));
    const confirm = panel.getByRole('button', { name: 'Xóa toàn bộ' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(panel.getByLabelText('Gõ XÓA để xác nhận'), { target: { value: 'xoa' } });
    fireEvent.click(confirm);
    await panel.findByText('Đã xóa toàn bộ cây trên thiết bị này.');
    await settle();
    expect(await titles()).toEqual([]);
    expect(await treeStorage.loadDraft('received')).toBeNull();
    expect((await treeStorage.loadDraft('mine'))?.auto).toBe('blank');
    expect(localStorage.getItem('merryconnect.v1.tree')).toBeNull();
    expect(localStorage.getItem('merryconnect.v1.progress')).toBe('{}');
    expect(localStorage.getItem('merryconnect.v1.audio')).toBe('{"volume":0.2}');
    expect(selectedTab()).toContain('Cây của tôi');

    // a reload stays empty, and a new tree can be made
    cleanup();
    await visit();
    expect(await titles()).toEqual([]);
    fireEvent.click(screen.getAllByRole('button', { name: /Tạo cây mới/ })[0]);
    await screen.findByRole('region', { name: 'Trang trí cây' });
    fireEvent.click(screen.getByRole('button', { name: 'Sửa thiệp' }));
    fireEvent.click(screen.getByRole('button', { name: '+ 💌 Lời chúc' }));
    expect(screen.getByRole('heading', { name: 'Thiệp mới' })).toBeTruthy();
  });
});

describe('Backup & Reset lives in Settings only', () => {
  const settings = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    return within(screen.getByRole('dialog', { name: 'Cài đặt' }));
  };

  it('is gone from Build Tree', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    const build = within(screen.getByRole('region', { name: 'Trang trí cây' }));
    expect(build.queryByText(/Sao lưu|đặt lại|Xuất JSON|Cây trống mới|Mở cây mẫu/i)).toBeNull();
  });

  it('opens the sample tree, keeping the current one, and resets opened cards', async () => {
    await treeStorage.saveDraft({ ...seedTree('vi'), id: 'own', title: 'Cây riêng' }, 'mine');
    await visit();
    localStorage.setItem('merryconnect.v1.progress', '{}');
    const panel = settings();
    fireEvent.click(panel.getByRole('button', { name: /Mở cây mẫu/ }));
    await panel.findByText('Đã mở cây mẫu.');
    expect((await treeStorage.list()).map((m) => m.title)).toContain('Cây riêng');
    vi.stubGlobal('confirm', () => true);
    fireEvent.click(panel.getByRole('button', { name: /Đặt lại trạng thái đã mở/ }));
    expect(panel.getByText('Thiệp và hộp quà đã trở lại chưa mở.')).toBeTruthy();
  });

  it('offers nothing that edits your own tree while a gift is shown', async () => {
    await visit(await linkTo(gift()));
    fireEvent.click(await screen.findByRole('button', { name: /^Lưu vào Cây của/ }));
    const panel = settings();
    expect(panel.queryByRole('button', { name: /Mở cây mẫu|trạng thái đã mở/ })).toBeNull();
    expect(panel.getByRole('button', { name: /Xuất bản sao lưu/ })).toBeTruthy();
  });
});

describe('what Settings hides for now', () => {
  beforeEach(() => Object.assign(SETTINGS_FEATURES, { backup: false, sampleTree: false }));

  it('shows no backup, no sample tree and no word of them, but still resets', async () => {
    await treeStorage.saveDraft({ ...seedTree('vi'), id: 'own', title: 'Cây riêng' }, 'mine');
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    const panel = within(screen.getByRole('dialog', { name: 'Cài đặt' }));
    fireEvent.click(panel.getByRole('button', { name: /Đặt lại dữ liệu/ }));
    expect(screen.getByRole('dialog', { name: 'Cài đặt' }).textContent).not.toMatch(/JSON|sao lưu|cây mẫu/i);
    expect(screen.queryByTestId('backup-file')).toBeNull();
    expect(panel.getByRole('button', { name: /Đặt lại trạng thái đã mở/ })).toBeTruthy();
    expect(panel.getByRole('button', { name: 'Xóa toàn bộ' })).toBeTruthy();
  });
});

describe('the JSON file of a tree hidden for now', () => {
  beforeEach(() => { TREE_FILE_FEATURES.json = false; });
  const noImport = () => {
    expect(screen.queryByRole('button', { name: /Nhập file JSON/ })).toBeNull();
    expect(document.querySelector('input[type=file][accept*=json]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/file JSON|bản JSON/);
  };

  it('asks only for a link on the empty gift screen and in the received list', async () => {
    await visit();
    fireEvent.click(screen.getByRole('tab', { name: /Cây tặng/ }));
    expect(screen.getByText(/hãy dán link vào đây/)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Link hoặc mã' })).toBeTruthy();
    noImport();
  });

  it('offers only a link in the saved list', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /^\W*Cây đã lưu$/u }));
    await screen.findByRole('textbox', { name: 'Link hoặc mã' });
    noImport();
  });

  it('downloads no file from a saved tree, and keeps the other buttons', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu vào Cây đã lưu' }));
    await waitFor(async () => expect((await treeStorage.list()).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^\W*Cây đã lưu$/u }));
    await screen.findByRole('button', { name: /^Xóa / });
    expect(screen.queryByRole('button', { name: 'JSON' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sao' })).toBeTruthy();
  });

  it('offers only a link on a broken one', async () => {
    await visit('#tree=broken');
    await screen.findByRole('alert');
    expect(screen.getByRole('textbox', { name: 'Link hoặc mã' })).toBeTruthy();
    noImport();
  });
});

describe('putting the menu away on a wide screen', () => {
  const KEY = 'merryconnect.v1.sidebar';
  const menu = () => document.getElementById('app-menu')!;
  const hide = () => fireEvent.click(screen.getByRole('button', { name: 'Ẩn menu' }));
  const show = () => screen.queryByRole('button', { name: 'Hiện menu' });
  const press = (target: Element = document.body, more = {}) => fireEvent.keyDown(target, { key: '[', ...more });

  it('is open to begin with, and leaves the controls behind when put away', async () => {
    await visit();
    expect(show()).toBeNull();
    expect(menu().className).toContain('lg:visible');
    hide();
    expect(menu().className).toContain('lg:invisible');
    expect(menu().hasAttribute('inert')).toBe(true);
    const dock = within(screen.getByRole('group', { name: 'Điều khiển nhanh' }));
    for (const name of ['Phát nhạc', 'Tắt tiếng', 'Phóng to', 'Thu nhỏ', 'Đặt lại góc nhìn', '360°']) expect(dock.getByRole('button', { name })).toBeTruthy();
    fireEvent.click(dock.getByRole('button', { name: '360°' }));
    expect(dock.getByRole('button', { name: '360°' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(show()!);
    expect(show()).toBeNull();
    expect(menu().hasAttribute('inert')).toBe(false);
  });

  it('leaves the music playing', async () => {
    await visit();
    const inMenu = within(menu());
    await act(async () => { fireEvent.click(inMenu.getByRole('button', { name: 'Phát nhạc' })); });
    hide();
    expect(audioEngine.getSnapshot().playing).toBe(true);
    const dock = within(screen.getByRole('group', { name: 'Điều khiển nhanh' }));
    await act(async () => { fireEvent.click(dock.getByRole('button', { name: 'Tạm dừng nhạc' })); });
    expect(audioEngine.getSnapshot().playing).toBe(false);
  });

  it('moves focus to the opposite button', async () => {
    await visit();
    screen.getByRole('button', { name: 'Ẩn menu' }).focus();
    hide();
    expect(document.activeElement).toBe(show());
    fireEvent.click(show()!);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ẩn menu' }));
  });

  it('answers to “[”, but not while typing, with a dialog open or with a modifier', async () => {
    await visit();
    press();
    expect(show()).toBeTruthy();
    press();
    expect(show()).toBeNull();
    press(document.body, { ctrlKey: true });
    const field = document.body.appendChild(document.createElement('input'));
    press(field);
    field.remove();
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    press();
    expect(show()).toBeNull();
  });

  it('is remembered after a reload', async () => {
    await visit();
    hide();
    expect(localStorage.getItem(KEY)).toBe('hidden');
    cleanup();
    await visit();
    expect(show()).toBeTruthy();
    fireEvent.click(show()!);
    expect(localStorage.getItem(KEY)).toBe('open');
  });

  it('pushes the page over rather than lying on it, starting in the click itself', async () => {
    await visit();
    hide();
    // no frame has passed: it is the menu's own column that is going, for the page beside it to follow
    for (const name of ['lg:-ml-[calc(300px+env(safe-area-inset-left))]', 'lg:motion-safe:transition-[margin,visibility]', 'lg:duration-[250ms]']) expect(menu().className).toContain(name);
    fireEvent.click(show()!);
    expect(menu().className).toContain('lg:motion-safe:transition-[margin]');
    expect(menu().className).not.toContain('lg:-ml-');
  });

  it('works when storage cannot be used', async () => {
    const read = Storage.prototype.getItem, write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
      if (key === KEY) throw new Error('blocked');
      return read.call(this, key);
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === KEY) throw new Error('blocked');
      write.call(this, key, value);
    });
    await visit();
    hide();
    expect(show()).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe('tree kinds', () => {
  const mine = async () => (await treeStorage.loadDraft('mine'))!.tree;

  it('names the kind after generating, applies it, and lets Build Tree change it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ name: 'Xưởng máy', provider: 'gemini' }))));
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    fireEvent.change(screen.getByLabelText('Tạo mẫu bằng AI'), { target: { value: 'cây máy móc' } });
    fireEvent.click(screen.getByRole('button', { name: /Tạo mẫu$/ }));
    const result = within(await screen.findByRole('region', { name: 'Mẫu vừa tạo' }));
    expect(result.getByText(/Cơ khí bánh răng/)).toBeTruthy();
    fireEvent.click(result.getByRole('button', { name: /Áp dụng lên cây hiện tại/ }));
    await new Promise((r) => setTimeout(r, 350));
    expect([(await mine()).archetype, (await mine()).topper]).toEqual(['mechanical_gear', 'gear']);

    fireEvent.click(screen.getByText('🎨 Cây đèn & trang trí'));
    expect(screen.queryByRole('button', { name: 'Phủ tuyết' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Bánh kem nhiều tầng/ }));
    await new Promise((r) => setTimeout(r, 350));
    expect((await mine()).archetype).toBe('pastry_cake');
    fireEvent.click(screen.getByRole('button', { name: '🎄 Thông cổ điển' }));
    expect(screen.getByRole('button', { name: 'Phủ tuyết' })).toBeTruthy();
  });
});

describe('gift boxes under the tree', () => {
  const save = () => new Promise((r) => setTimeout(r, 350));
  const boxed = (tree: Tree): Tree => ({ ...tree, decor: ['baubles', 'gifts'] });
  const reveal = () => screen.getByRole('dialog', { name: /^Hộp quà \d$/ });
  const open = (n: number) => fireEvent.click(screen.getByRole('button', { name: `Mở hộp quà ${n}` }));
  const close = () => fireEvent.keyDown(window, { key: 'Escape' });
  const progress = () => JSON.parse(localStorage.getItem('merryconnect.v1.progress')!);

  it('opens a box with its surprise, remembers it apart from the cards, and apart from My Tree', async () => {
    await treeStorage.saveDraft(boxed({ ...seedTree('vi'), id: 'gift' }), 'mine');
    await visit(await linkTo(boxed({ ...gift(), gifts: [{ slot: 0, surprise: 'sparkle', label: 'Phiếu trà sữa', note: 'Tối thứ bảy nha' }] })));
    await openGift(/Mở cây/);

    open(1);
    expect(reveal().querySelector('[data-surprise]')!.getAttribute('data-surprise')).toBe('sparkle');
    expect(within(reveal()).getByText('Pháo hoa lấp lánh!')).toBeTruthy();
    expect(within(reveal()).getByText(/Phiếu trà sữa/)).toBeTruthy();
    expect(within(reveal()).getByText('Tối thứ bảy nha')).toBeTruthy();
    close();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/Đã mở 1 \/ 6 hộp quà/)).toBeTruthy(); // Escape closed the box, not Open Cards
    expect(screen.getByText('Đã mở 0 / 9 thiệp')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hộp quà 1, đã mở' })).toBeTruthy();
    expect(progress()['in:gift']).toMatchObject({ opened: [], gifts: [0] });

    fireEvent.click(screen.getByRole('tab', { name: /Cây của tôi/ }));
    expect(screen.getByRole('button', { name: 'Mở hộp quà 1' })).toBeTruthy();

    await save();
    cleanup();
    await visit();
    fireEvent.click(screen.getByRole('tab', { name: /Cây của Anh/ }));
    expect(screen.getByRole('button', { name: 'Hộp quà 1, đã mở' })).toBeTruthy();
  });

  it('starts every box of an older tree closed, and closes them again after a reset', async () => {
    await treeStorage.saveDraft(boxed(seedTree('vi')), 'mine');
    // progress saved before boxes could be opened
    localStorage.setItem('merryconnect.v1.progress', JSON.stringify({ [seedTree('vi').id]: { opened: [], rsvp: {} } }));
    await visit();
    const states = () => screen.getAllByRole('button', { name: /hộp quà \d|^Hộp quà \d/i }).map((b) => b.getAttribute('data-state'));
    expect(states()).toEqual(Array(6).fill('unopened'));
    open(2);
    close();
    expect(states()).toEqual(['unopened', 'opened', 'unopened', 'unopened', 'unopened', 'unopened']);

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại trạng thái đã mở/ }));
    close();
    expect(states()).toEqual(Array(6).fill('unopened'));
    await save();
    cleanup();
    await visit();
    expect(states()).toEqual(Array(6).fill('unopened'));
    vi.restoreAllMocks();
  });

  it('shuts the boxes again when what is under the tree is new', async () => {
    await treeStorage.saveDraft(boxed(seedTree('vi')), 'mine');
    await visit();
    const opened = () => screen.queryAllByRole('button', { name: /^Hộp quà \d, đã mở$/ }).length;
    const openTwo = () => { for (const n of [1, 2]) { open(n); close(); } };
    const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

    openTwo();
    click(/Trang trí cây/);
    fireEvent.click(screen.getByText('🎨 Cây đèn & trang trí'));
    click('🎄 Thông cổ điển'); // the kind it already is
    expect(opened()).toBe(2);
    click('⛄ Người tuyết');
    expect(opened()).toBe(0);

    openTwo();
    fireEvent.click(screen.getByText('🎁 Bất ngờ trong hộp quà'));
    click('⭐ Ngôi sao'); // a new surprise in the first box only
    expect(opened()).toBe(1);
    click(/Đóng lại tất cả hộp quà/);
    expect(opened()).toBe(0);

    openTwo();
    click(/Cổ điển ấm áp/);
    click(/Áp dụng lên cây hiện tại/);
    expect(opened()).toBe(0);
  });

  it.each([[1, 'heart'], [2, 'star'], [3, 'snowflake'], [4, 'sparkle']])('opens box %i of an older tree with the default %s surprise', async (n, kind) => {
    await treeStorage.saveDraft(boxed(seedTree('vi')), 'mine');
    await visit();
    open(n);
    expect(reveal().querySelector('[data-surprise]')!.getAttribute('data-surprise')).toBe(kind);
  });

  it('is customised in Build Tree, where previewing does not open it', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    fireEvent.click(screen.getByText('🎁 Bất ngờ trong hộp quà'));
    fireEvent.click(screen.getByRole('button', { name: /Đặt hộp quà dưới cây/ }));
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh hộp/ }));
    open(2); // on the tree, in Edit box mode: picks that box for editing
    expect(screen.queryByRole('dialog')).toBeNull();
    const choices = screen.getByRole('group', { name: 'Bất ngờ bên trong' }); // the decorations have a ❄️ too
    fireEvent.click(within(choices).getByRole('button', { name: /Bông tuyết/ }));
    fireEvent.change(screen.getByLabelText(/Phiếu quà/), { target: { value: 'Một cái ôm' } });
    fireEvent.click(screen.getByRole('button', { name: /Xem thử bất ngờ/ }));
    expect(within(reveal()).getByText('Bông tuyết đầu mùa')).toBeTruthy();
    close();
    await save();
    expect((await treeStorage.loadDraft('mine'))!.tree.gifts).toEqual([{ slot: 1, surprise: 'snowflake', label: 'Một cái ôm' }]);
    expect(progress()).toEqual({});
  });
});

describe('the tree stays interactive beside Build Tree and Edit Cards', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const escape = () => fireEvent.keyDown(window, { key: 'Escape' });
  const panel = (name = 'Sửa thiệp') => screen.getByRole('region', { name });
  const [card, other] = seedTree('vi').cards;
  /** The card's tag on the tree, not its row in the panel. */
  const tag = (c = card) => screen.getByRole('button', { name: c.title });
  const row = (c = card) => within(within(panel()).getByRole('list', { name: 'Thiệp trên cây' })).getByText(c.title, { exact: false, selector: 'button' });
  const expanded = (c = card) => row(c).getAttribute('aria-expanded');
  const pressed = (name: RegExp | string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');
  const title = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Tiêu đề/ });
  const save = () => new Promise((r) => setTimeout(r, 350));
  const mine = async () => (await treeStorage.loadDraft('mine'))!.tree;
  const start = async (tab: 'Trang trí cây' | 'Sửa thiệp') => {
    await treeStorage.saveDraft({ ...seedTree('vi'), decor: ['gifts'] }, 'mine');
    await visit();
    click(tab);
  };
  const openBoxAndReturn = (n = 2) => {
    click(`Mở hộp quà ${n}`);
    expect(screen.getByRole('dialog', { name: `Hộp quà ${n}` })).toBeTruthy();
    escape();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: `Hộp quà ${n}, đã mở` })).toBeTruthy();
  };

  it('switches between the two tabs, each with only its own controls', async () => {
    await start('Trang trí cây');
    const build = within(panel('Trang trí cây'));
    expect(build.queryByRole('tablist', { name: 'Quản lý thiệp' })).toBeNull();
    expect(build.queryByRole('list', { name: /Thiệp trên cây|Loại thiệp/ })).toBeNull();
    expect(build.queryByRole('button', { name: /^\+ |Tạo loại thiệp mới|^Sửa |^Đưa (lên|xuống) / })).toBeNull();

    click('Sửa thiệp');
    expect(screen.queryByRole('region', { name: 'Trang trí cây' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sửa thiệp' }).getAttribute('aria-current')).toBe('page');
    expect(within(panel()).getByRole('list', { name: 'Thiệp trên cây' })).toBeTruthy();
    expect(within(panel()).queryByText(/Mẫu nhanh|Cây đèn & trang trí|Bất ngờ trong hộp quà|Lời kết|Tên cây/)).toBeNull();

    click('Trang trí cây');
    expect(screen.queryByRole('list', { name: 'Thiệp trên cây' })).toBeNull();
    click('Đóng bảng');
    expect(screen.queryByRole('region', { name: 'Trang trí cây' })).toBeNull();
  });

  it('opens cards and gift boxes from the tree in Build Tree, which cannot move cards', async () => {
    await start('Trang trí cây');
    for (const mode of [/Mở xem/, /Chỉnh hộp/]) {
      click(mode);
      fireEvent.click(tag());
      expect(screen.getByRole('dialog', { name: card.title })).toBeTruthy();
      escape();
    }
    click(/Mở xem/);
    openBoxAndReturn();
    expect(screen.queryByRole('button', { name: /Sắp xếp/ })).toBeNull();
  });

  it('selects a card tapped on the tree in Edit Cards, and still opens gift boxes', async () => {
    await start('Sửa thiệp');
    expect(pressed(/Chọn/)).toBe('true');
    fireEvent.click(tag());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(expanded()).toBe('true');
    expect(title().value).toBe(card.title);
    expect(pressed(/Chọn/)).toBe('true'); // a tap alone never lets the next one move the card
    openBoxAndReturn();
    click(/Sắp xếp/);
    openBoxAndReturn(3);
  });

  it('turns on Arrange when a card is picked in the list', async () => {
    await start('Sửa thiệp');
    fireEvent.click(row());
    expect(pressed(/Sắp xếp/)).toBe('true');
    fireEvent.click(row()); // deselect
    expect(expanded()).toBe('false');
  });

  // jsdom lays nothing out, so the flat drawing is given a size: 500 by 620, as drawn
  const flatDrag = (to: [number, number], finish: 'drop' | 'escape' = 'drop') => {
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return (this.tagName === 'BUTTON' ? { left: 0, top: 0, width: 0, height: 0 } : { left: 0, top: 0, width: 500, height: 620 }) as DOMRect;
    });
    const at = { pointerId: 5, button: 0, isPrimary: true };
    fireEvent.pointerDown(tag(), { ...at, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { ...at, clientX: to[0], clientY: to[1] });
    if (finish === 'escape') escape();
    fireEvent.pointerUp(window, { ...at, clientX: to[0], clientY: to[1] });
    fireEvent.click(tag(), { detail: 1 });
    box.mockRestore();
  };
  const where = async (c = card) => { await save(); return (await mine()).cards.find((x) => x.id === c.id)!.pos; };

  it('drags a card on the flat tree in Arrange, and undoes it', async () => {
    await start('Sửa thiệp');
    click(/Sắp xếp/);
    expect(screen.queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
    flatDrag([290, 250]);
    const moved = await where();
    expect(moved).not.toEqual(card.pos);
    expect(moved.h).toBeCloseTo((3.3 - 0.75) / 4.15, 2);
    expect(expanded()).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    click(/Hoàn tác di chuyển/);
    expect(await where()).toEqual(card.pos);
    expect(screen.queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
  });

  it('puts the card back on Escape, leaving the panel open', async () => {
    await start('Sửa thiệp');
    click(/Sắp xếp/);
    flatDrag([290, 250], 'escape');
    expect(await where()).toEqual(card.pos);
    expect(panel()).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
  });

  it('does not drag outside Arrange, where the tag still just picks the card', async () => {
    await start('Sửa thiệp');
    flatDrag([290, 250]);
    expect(await where()).toEqual(card.pos);
    expect(expanded()).toBe('true');
  });

  it('undoes a whole run of a slider at once, also from the keyboard', async () => {
    await start('Sửa thiệp');
    fireEvent.click(row());
    const height = screen.getByLabelText('Độ cao');
    fireEvent.change(height, { target: { value: '0.5' } });
    fireEvent.change(height, { target: { value: '0.6' } });
    expect((await where()).h).toBe(0.6);
    fireEvent.keyDown(title(), { key: 'z', ctrlKey: true }); // the field's own undo
    expect((await where()).h).toBe(0.6);
    fireEvent.keyDown(height, { key: 'z', ctrlKey: true });
    expect(await where()).toEqual(card.pos);
  });

  it('has no reorder or edit buttons on the card rows', async () => {
    await start('Sửa thiệp');
    const list = within(panel()).getByRole('list', { name: 'Thiệp trên cây' });
    expect(within(list).queryByRole('button', { name: /Đưa (lên|xuống)|^Sửa |↑|↓|✎/ })).toBeNull();
    expect(within(list).getAllByRole('button')).toHaveLength(2 * seedTree('vi').cards.length);
  });

  it('opens the form under a clicked row, one card at a time, and closes it on a second click', async () => {
    await start('Sửa thiệp');
    expect(screen.queryByRole('textbox', { name: /Tiêu đề/ })).toBeNull();
    fireEvent.click(row());
    expect(within(row().closest('li')!).getByRole<HTMLInputElement>('textbox', { name: /Tiêu đề/ }).value).toBe(card.title);
    fireEvent.click(row(other));
    expect([expanded(), expanded(other), title().value]).toEqual(['false', 'true', other.title]);
    fireEvent.click(row(other));
    expect(screen.queryByRole('textbox', { name: /Tiêu đề/ })).toBeNull();
  });

  it('keeps what was typed when another row, a new card or the types tab is picked', async () => {
    await start('Sửa thiệp');
    fireEvent.click(row());
    fireEvent.change(title(), { target: { value: 'Đang viết dở' } });
    fireEvent.click(row(other));
    fireEvent.click(row());
    click('+ 💌 Lời chúc');
    fireEvent.click(screen.getByRole('tab', { name: /Loại thiệp/ }));
    expect([expanded(), title().value]).toEqual(['true', 'Đang viết dở']);
    expect(screen.getByText('Hãy lưu hoặc hủy thiệp đang viết trước đã.')).toBeTruthy();
    click('Hủy');
    fireEvent.click(row(other));
    expect(title().value).toBe(other.title);
  });

  it('moves an untouched editor to the tapped card, but never drops what was typed', async () => {
    await start('Sửa thiệp');
    fireEvent.click(row());
    fireEvent.click(tag(other));
    expect(title().value).toBe(other.title);
    fireEvent.change(title(), { target: { value: 'Đang viết dở' } });
    fireEvent.click(tag());
    expect(title().value).toBe('Đang viết dở');
    expect(screen.getByText('Hãy lưu hoặc hủy thiệp đang viết trước đã.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('edits the title, message and sender of a card, then deletes it', async () => {
    vi.stubGlobal('confirm', () => true);
    await start('Sửa thiệp');
    fireEvent.click(row());
    fireEvent.change(title(), { target: { value: 'Tên mới' } });
    fireEvent.change(screen.getByLabelText(/Câu chuyện|Lời nhắn|Điều muốn nói/), { target: { value: 'Nội dung mới' } });
    fireEvent.change(screen.getByLabelText('Người gửi'), { target: { value: 'Em' } });
    click('Lưu thay đổi');
    await save();
    expect((await mine()).cards[0]).toMatchObject({ id: card.id, title: 'Tên mới', message: 'Nội dung mới', from: 'Em' });
    click('Xóa Tên mới');
    await save();
    expect((await mine()).cards.map((c) => c.id)).not.toContain(card.id);
  });

  it('typing and sliding in the panel opens nothing', async () => {
    await start('Sửa thiệp');
    fireEvent.click(row());
    const slider = screen.getByLabelText('Độ cao');
    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '0.5' } });
    fireEvent.pointerUp(slider);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('folds the panel away without losing a half-written card, while the tree stays usable', async () => {
    await start('Sửa thiệp');
    click('+ 💌 Lời chúc');
    fireEvent.change(title(), { target: { value: 'Đang viết dở' } });
    click('Thu gọn bảng điều khiển');
    expect(screen.queryByRole('textbox', { name: /Tiêu đề/ })).toBeNull();
    openBoxAndReturn();
    click('Mở rộng bảng điều khiển');
    expect(title().value).toBe('Đang viết dở');
  });

  it('brings a folded panel back for a card tapped on the tree, or a box picked in Build Tree', async () => {
    await start('Sửa thiệp');
    click('Thu gọn bảng điều khiển');
    fireEvent.click(tag());
    expect(screen.getByRole('button', { name: 'Thu gọn bảng điều khiển' })).toBeTruthy();

    click('Trang trí cây');
    click(/Chỉnh hộp/);
    click('Thu gọn bảng điều khiển');
    click('Mở hộp quà 3');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Thu gọn bảng điều khiển' })).toBeTruthy();
  });

  it('opens a link shared for co-editing as an ordinary gift', async () => {
    // links made before co-editing was taken out still carry the field
    await visit(await linkTo({ ...gift(), editMode: 'collaborative' } as Tree));
    fireEvent.click(await screen.findByRole('button', { name: /Lưu vào Cây của/ }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Tạo cây tặng lại/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Thêm thiệp ở Cây của tôi/ })).toBeNull();
  });
});

describe('occasions and fireworks', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const save = () => new Promise((r) => setTimeout(r, 350));
  const mine = async () => (await treeStorage.loadDraft('mine'))!.tree;
  const show = () => screen.queryByRole('button', { name: 'Bắn pháo hoa' });
  const tap = (el: Element, to = 10) => {
    fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(el, { pointerId: 1, button: 0, clientX: to, clientY: 10 });
  };
  const sky = () => document.querySelector('[data-sky]')!;
  const newYear = async () => {
    await treeStorage.saveDraft({ ...seedTree('vi'), decor: ['gifts'] }, 'mine');
    await visit();
    click(/Trang trí cây/);
    click('🎆 Năm mới');
    return vi.spyOn(audioEngine, 'boom').mockImplementation(() => {});
  };
  afterEach(() => vi.restoreAllMocks());

  it('has no fireworks on a Noel tree', async () => {
    const boom = vi.spyOn(audioEngine, 'boom');
    await visit();
    expect(show()).toBeNull();
    tap(sky());
    expect(boom).not.toHaveBeenCalled();
  });

  it('switches the occasion, keeping the cards, and back to Noel leaves no trace', async () => {
    await newYear();
    await save();
    expect((await mine()).occasion).toBe('newyear');
    expect((await mine()).cards).toHaveLength(9);
    expect(show()).toBeTruthy();
    click('🎄 Noel');
    await save();
    expect('occasion' in (await mine())).toBe(false);
    expect(show()).toBeNull();
  });

  it('launches from the button and from a tap on the sky, not from a drag, a card or a gift box', async () => {
    const boom = await newYear();
    click('Bắn pháo hoa');
    expect(boom).toHaveBeenCalledTimes(1);
    tap(sky());
    expect(boom).toHaveBeenCalledTimes(2);
    tap(sky(), 80);
    tap(screen.getByRole('button', { name: seedTree('vi').cards[0].title }));
    tap(screen.getByRole('button', { name: /Mở hộp quà 1/ }));
    tap(document.querySelector('svg polygon')!);
    expect(boom).toHaveBeenCalledTimes(2);
  });

  it('keeps the sky quiet while boxes are being edited', async () => {
    const boom = await newYear();
    click(/Chỉnh hộp/);
    tap(sky());
    expect(boom).not.toHaveBeenCalled();
  });
});

describe('Tết', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const save = () => new Promise((r) => setTimeout(r, 350));

  it('turns the gift boxes into lì xì with a lucky wish and the builder’s voucher', async () => {
    await treeStorage.saveDraft({ ...seedTree('vi'), decor: ['gifts'], gifts: [{ slot: 0, surprise: 'heart', label: 'Một chầu phở' }] }, 'mine');
    await visit();
    click(/Trang trí cây/);
    click('🧧 Tết');
    expect(screen.queryByRole('button', { name: /hộp quà \d/i })).toBeNull();
    click('Mở lì xì 1');
    const reveal = within(screen.getByRole('dialog', { name: 'Lì xì 1' }));
    expect(reveal.getByRole('heading', { name: 'Phát tài phát lộc' })).toBeTruthy();
    expect(reveal.getByText(/Một chầu phở/)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Lì xì 1, đã mở' })).toBeTruthy();
  });

  it('offers mai or đào on the blossom tree', async () => {
    await visit();
    click(/Trang trí cây/);
    fireEvent.click(screen.getByText('🎨 Cây đèn & trang trí'));
    click('🌼 Mai & đào Tết');
    click('🌸 Hoa đào');
    await save();
    expect((await treeStorage.loadDraft('mine'))!.tree).toMatchObject({ archetype: 'blossom_tet', colors: { foliage: '#e8789c' } });
    click('🌼 Hoa mai');
    await save();
    expect((await treeStorage.loadDraft('mine'))!.tree.colors?.foliage).toBeUndefined();
  });
});

describe('what hangs on a Tết tree', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const hung = () => [...document.querySelectorAll('[data-hang]')].map((x) => x.getAttribute('data-hang'));
  const shapes = seedTree('vi').cards.map((c) => c.shape);

  it('shows lì xì and thẻ lộc in place of boxes, and brings the shapes back for Noel', async () => {
    await visit();
    expect(hung()).toEqual(shapes);
    click(/Trang trí cây/);
    click('🧧 Tết');
    expect(new Set(hung())).toEqual(new Set(['lixi', 'tag']));
    expect(hung()).toHaveLength(shapes.length);
    click('🎄 Noel');
    expect(hung()).toEqual(shapes);
  });

  it('opens and edits a hung card as before, keeping its shape until another is picked', async () => {
    await treeStorage.saveDraft({ ...seedTree('vi'), occasion: 'tet' }, 'mine');
    await visit();
    const gift = seedTree('vi').cards.find((c) => c.shape === 'gift')!;
    click(gift.title);
    expect(screen.getByRole('dialog', { name: gift.title })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: gift.title }).getAttribute('data-state')).toBe('opened');
    click('Sửa thiệp');
    click(gift.title);
    expect(screen.getByRole('button', { name: '🧧 Lì xì', pressed: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '🎁 Hộp quà' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Lộc đầu năm' } });
    click('Lưu thay đổi');
    await new Promise((r) => setTimeout(r, 350));
    expect((await treeStorage.loadDraft('mine'))!.tree.cards.find((c) => c.id === gift.id)).toMatchObject({ title: 'Lộc đầu năm', shape: 'gift' });
  });
});

describe('the resizable side panel', () => {
  const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
  const open = async () => {
    await visit();
    click(/Trang trí cây/);
  };
  const region = () => screen.queryByRole('region', { name: 'Trang trí cây' });
  const handle = () => screen.getByRole('separator', { name: 'Độ rộng bảng điều khiển' });
  const width = () => Number(handle().getAttribute('aria-valuenow'));
  const drag = (from: number, to: number) => {
    fireEvent.pointerDown(handle(), { pointerId: 3, button: 0, clientX: from });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: to });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: to });
  };
  const resizeWindow = (w: number) => act(() => { window.innerWidth = w; window.dispatchEvent(new Event('resize')); });
  beforeEach(() => resizeWindow(1600));
  afterEach(() => { resizeWindow(1024); localStorage.removeItem('merryconnect.v1.panelWidth'); });

  it('slides away and comes back from the button on the edge', async () => {
    await open();
    click('Thu gọn bảng điều khiển');
    expect(region()).toBeNull();
    expect(screen.getByTestId('stage').className).not.toContain('var(--panel)');
    click('Mở rộng bảng điều khiển');
    expect(region()).toBeTruthy();
    expect(screen.getByTestId('stage').className).toContain('var(--panel)');
  });

  it('closes on Escape and toggles on backslash, but leaves the keys to a field', async () => {
    await open();
    fireEvent.keyDown(screen.getByLabelText('Tên cây'), { key: 'Escape' });
    expect(region()).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(region()).toBeNull();
    fireEvent.keyDown(window, { key: '\\' });
    expect(region()).toBeTruthy();
  });

  it('starts at 380, is dragged between 320 and 45% of the window, and is remembered', async () => {
    await open();
    expect(width()).toBe(380);
    drag(1000, 900);
    expect(width()).toBe(480);
    drag(1000, 100);
    expect(width()).toBe(720);
    drag(100, 1500);
    expect(width()).toBe(320);
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' });
    expect(width()).toBe(344);
    expect(localStorage.getItem('merryconnect.v1.panelWidth')).toBe('344');
    cleanup();
    await open();
    expect(width()).toBe(344);
    fireEvent.doubleClick(handle());
    expect(width()).toBe(380);
  });

  it('keeps a closed panel on screen, out of reach, only while it slides out', async () => {
    await open();
    click('Đóng bảng');
    const leaving = document.querySelector('section')!;
    expect(leaving.hasAttribute('inert')).toBe(true);
    expect(leaving.className).toContain('translate-x-');
    expect(region()).toBeNull();
    await waitFor(() => expect(document.querySelector('section')).toBeNull());
  });

  it('closes at once when reduced motion is asked for', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    try {
      await open();
      click('Đóng bảng');
      expect(document.querySelector('section')).toBeNull();
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      vi.stubGlobal('Blob', NodeBlob);
    }
  });

  it('comes back after a reload as it was, folded or open, and not at all once closed', async () => {
    await open();
    click('Thu gọn bảng điều khiển');
    cleanup();
    await visit();
    expect(screen.getByRole('button', { name: 'Mở rộng bảng điều khiển' })).toBeTruthy();
    expect(region()).toBeNull();
    click('Mở rộng bảng điều khiển');
    cleanup();
    await visit();
    expect(region()).toBeTruthy();
    click('Đóng bảng');
    cleanup();
    await visit();
    expect(region()).toBeNull();
  });

  it('narrows with the window without forgetting the chosen width', async () => {
    localStorage.setItem('merryconnect.v1.panelWidth', '700');
    await open();
    expect(width()).toBe(700);
    resizeWindow(1000);
    expect(width()).toBe(450);
    resizeWindow(1600);
    expect(width()).toBe(700);
  });
});

describe('music that follows the theme', () => {
  it('switches with the holiday picked by hand', async () => {
    audioEngine.choose('auto');
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /Tết/ })[0]);
    expect(audioEngine.getSnapshot().trackUrl).toBe(TET_TRACK);
    fireEvent.click(screen.getAllByRole('button', { name: /Noel/ })[0]);
    expect(audioEngine.getSnapshot().trackUrl).toBe(DEFAULT_TRACK);
  });
});

describe('a prompt for another theme, and the cat', () => {
  const generate = async (prompt: string) => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ provider: 'mock' }), { status: 200 })));
    fireEvent.change(screen.getByLabelText('Tạo mẫu bằng AI'), { target: { value: prompt } });
    fireEvent.click(screen.getByRole('button', { name: /Tạo mẫu$/ }));
    await screen.findByRole('region', { name: 'Mẫu vừa tạo' });
  };
  const open = async () => {
    audioEngine.choose('auto');
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
    fireEvent.click(screen.getByText(/Kỷ niệm chuyến đi/));
  };
  const question = () => screen.queryByRole('dialog', { name: 'Đổi chủ đề?' });

  it('asks first, then changes the tree and plays its music; a matching prompt is not asked about', async () => {
    await open();
    await generate('cây anh đào');
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: false, trackUrl: DEFAULT_TRACK });
    fireEvent.click(within(question()!).getByRole('button', { name: 'Đổi và phát nhạc' }));
    expect(question()).toBeNull();
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: true, trackUrl: TET_TRACK });
    await generate('hoa đào nở rộ');
    expect(question()).toBeNull();
  });

  it('stays in the theme when told to, even after applying the look', async () => {
    await open();
    await generate('cây anh đào');
    fireEvent.click(within(question()!).getByRole('button', { name: 'Giữ Noel' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Mẫu vừa tạo' })).getByRole('button', { name: /Áp dụng lên cây/ }));
    expect(screen.getByRole('button', { name: /🎄 Noel/, pressed: true })).toBeTruthy();
    expect(audioEngine.getSnapshot()).toMatchObject({ playing: false, trackUrl: DEFAULT_TRACK });
  });

  it('has a cat to pet, which can be put away in the settings', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Vuốt Nhím' }));
    expect(screen.getByText(/Meo meo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cài đặt/ }));
    fireEvent.click(screen.getByLabelText(/Nhím cạnh cây/));
    expect(screen.queryByRole('button', { name: 'Vuốt Nhím' })).toBeNull();
    fireEvent.click(screen.getByLabelText(/Nhím cạnh cây/));
  });

  it('names the cat above its head on a tap or a hover, and never the corgi', async () => {
    await visit();
    const name = () => screen.queryByTestId('cat-name');
    const cat = screen.getByRole('button', { name: 'Vuốt Nhím' });
    expect(name()).toBeNull();
    fireEvent.pointerEnter(cat, { pointerType: 'mouse' });
    expect(name()!.textContent).toBe('Nhím');
    // the hint sits in the same stack, above the name
    expect(screen.getByRole('tooltip').nextElementSibling).toBe(name());
    expect(screen.getByRole('tooltip').textContent).toBe('Chạm để vuốt Nhím 🐾');
    fireEvent.pointerLeave(cat);
    expect(name()).toBeNull();
    fireEvent.click(cat);
    expect(screen.getByText(/Meo meo! Nhím đây/).nextElementSibling).toBe(name());
    fireEvent.click(screen.getByRole('button', { name: 'Vỗ về cún' }));
    expect(name()).toBeNull();
  });

  it('has a corgi too: a tap on one pet never answers for the other, and each has its own switch', async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: 'Vỗ về cún' }));
    expect(screen.getByText(/Gâu gâu/)).toBeTruthy();
    expect(screen.queryByText(/Meo meo/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vuốt Nhím' }));
    expect(screen.getByText(/Meo meo/)).toBeTruthy();
    expect(screen.queryByText(/Gâu gâu/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Cài đặt/ }));
    // the toys need the 3D view to fly in: the flat one offers none
    expect(screen.queryByRole('button', { name: /Ném xương|Ném cuộn len/ })).toBeNull();
    fireEvent.click(screen.getByLabelText(/Chó cạnh cây/));
    expect(screen.queryByRole('button', { name: 'Vỗ về cún' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Vuốt Nhím' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Chó cạnh cây/));
  });
});

describe('feeding the pets', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the hunger sign, offers Vietnamese food and lets the pet eat it up', async () => {
    markGuideSeen();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await visit();
    const wait = (seconds: number) => act(async () => { vi.advanceTimersByTime(seconds * 1000); });
    expect(screen.queryByTestId('cat-hungry')).toBeNull();
    await wait(31);
    fireEvent.click(screen.getByTestId('cat-hungry'));
    const menu = screen.getByRole('dialog', { name: 'Cho Nhím ăn' });
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['✕', 'Royal Canin', 'Whiskas', 'Me-O', 'Catsrang', "Cat's Eye", 'Whiskas']);
    expect(within(menu).getByText(/Pate/)).toBeTruthy();
    fireEvent.click(within(menu).getByRole('button', { name: 'Me-O' }));
    expect(screen.queryByTestId('cat-hungry')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cho Nhím ăn' })).toHaveProperty('disabled', true);
    await wait(5);
    expect(Number(screen.getByTestId('cat-bowl').dataset.left)).toBeLessThan(18);
    await wait(30);
    expect(screen.queryByTestId('cat-bowl')).toBeNull();
    // the dog has its own button and its own food
    fireEvent.click(screen.getByRole('button', { name: 'Cho cún ăn' }));
    expect(within(screen.getByRole('dialog', { name: 'Cho cún ăn' })).getAllByRole('button').map((b) => b.textContent))
      .toEqual(['✕', 'Royal Canin', 'SmartHeart', 'Ganador', 'Zenith']);
  });

  const feedsBoth = async () => {
    const wait = (seconds: number) => act(async () => { vi.advanceTimersByTime(seconds * 1000); });
    await wait(31);
    expect(screen.getByTestId('cat-hungry')).toBeTruthy();
    expect(screen.getByTestId('dog-hungry')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cho Nhím ăn' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Cho Nhím ăn' })).getByRole('button', { name: 'Me-O' }));
    await wait(2);
    expect(screen.getByTestId('cat-bowl')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cho cún ăn' })).toHaveProperty('disabled', false);
  };

  it('feeds them while Open Cards is on', async () => {
    markGuideSeen();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Mở thiệp/ }));
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await feedsBoth();
  });

  it('feeds them beside a gift opened from its link, which starts in Open Cards', async () => {
    markGuideSeen();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await visit(await linkTo(gift()));
    fireEvent.click(await screen.findByRole('button', { name: /Mở cây/ }));
    await screen.findByRole('progressbar');
    await feedsBoth();
  });
});

describe('the pets’ buttons on a phone', () => {
  beforeEach(() => { vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PHONE, addEventListener() {}, removeEventListener() {} })); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  const button = (pet: string) => screen.getByRole('button', { name: `Menu của ${pet}` });
  const menu = (pet: string) => screen.queryByRole('group', { name: `Menu của ${pet}` });

  it('keeps one button for each pet, with one menu open at a time', async () => {
    markGuideSeen();
    await visit();
    expect(screen.queryByRole('button', { name: /Cho Nhím ăn|Cho cún ăn|Ném / })).toBeNull();
    fireEvent.click(button('Nhím'));
    expect(within(menu('Nhím')!).getByRole('button', { name: 'Cho ăn' })).toBeTruthy();
    fireEvent.click(button('Corgi'));
    expect(menu('Nhím')).toBeNull();
    expect(menu('Corgi')).toBeTruthy();
    // a tap elsewhere puts it away, and so does Escape
    fireEvent.click(screen.getByTestId('pet-menu-backdrop'));
    expect(menu('Corgi')).toBeNull();
    fireEvent.click(button('Corgi'));
    fireEvent.pointerDown(screen.getByRole('button', { name: /Cài đặt/ }));
    expect(menu('Corgi')).toBeNull();
    fireEvent.click(button('Corgi'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(menu('Corgi')).toBeNull();
  });

  it('shows who is hungry on the button, and feeds from the menu', async () => {
    markGuideSeen();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await visit();
    expect(button('Nhím').dataset.hungry).toBeUndefined();
    await act(async () => { vi.advanceTimersByTime(31_000); });
    expect(button('Nhím').dataset.hungry).toBe('true');
    fireEvent.click(button('Nhím'));
    fireEvent.click(within(menu('Nhím')!).getByRole('button', { name: 'Cho ăn' }));
    expect(menu('Nhím')).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Cho Nhím ăn' })).getByRole('button', { name: 'Me-O' }));
    expect(button('Nhím').dataset.hungry).toBeUndefined();
  });
});

describe('tapping the pets', () => {
  it('has the corgi bark every time', async () => {
    markGuideSeen();
    const voice = await import('./services/dogVoice');
    const said = vi.spyOn(voice, 'dogSays').mockReturnValue(true);
    await visit();
    const dog = screen.getByRole('button', { name: 'Vỗ về cún' });
    for (let i = 0; i < 3; i++) fireEvent.click(dog);
    expect(said.mock.calls).toEqual([['woof'], ['woof'], ['woof']]);
    said.mockRestore();
  });
});

describe('stroking the pets', () => {
  it('strokes with a rub in the flat view, and does not take it for a tap', async () => {
    markGuideSeen();
    await visit();
    const cat = screen.getByRole('button', { name: 'Vuốt Nhím' });
    fireEvent.pointerDown(cat, { button: 0, isPrimary: true, pointerId: 1, clientX: 10, clientY: 10 });
    for (const x of [60, 10, 60, 10]) fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: 10 });
    expect(screen.getByTestId('cat-stroke').textContent).toBe('💕');
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.click(cat);
    expect(screen.queryByTestId('cat-stroke')).toBeNull();
    expect(screen.queryByText(/Meo meo|Gru gru/)).toBeNull();
  });
});
