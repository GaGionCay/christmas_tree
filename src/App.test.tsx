// @vitest-environment jsdom
import 'fake-indexeddb/auto';
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { Blob as NodeBlob } from 'node:buffer';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from './App';
import { seedTree } from './data/seed';
import { readShareHash } from './lib/link';
import { MAX_LINK_DATA, encodeTree } from './lib/share';
import { DEFAULT_TRACK, DEFAULT_TRACK_NAME, audioEngine } from './services/audioEngine';
import { treeStorage } from './services/treeStorageService';
import { StoreProvider } from './store';
import type { Tree } from './types';

// no WebGL in jsdom, so the flat tree is used; set before the app modules load
vi.hoisted(() => {
  // a video track, so that the backdrop can be tested too
  vi.stubEnv('VITE_AUDIO_TRACK_URL', './media/holiday-jazz-ambience.mp4');
  HTMLCanvasElement.prototype.getContext = () => null;
  // jsdom does not play media
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLMediaElement.prototype.pause = () => {};
});

// jsdom's Blob cannot stream; link compression needs one that can
const DomBlob = window.Blob;
beforeAll(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const visit = async (hash = '') => {
  history.replaceState(null, '', `/${hash}`);
  render(<StoreProvider><App /></StoreProvider>);
  await screen.findAllByRole('tab');
};
const workspaceTabs = () => within(screen.getByRole('tablist', { name: 'Không gian' }));
const selectedTab = () => workspaceTabs().getByRole('tab', { selected: true }).textContent;
const greeting = () => screen.queryByRole('dialog', { name: /Bạn nhận được một cây thông Noel/ });
const linkTo = async (tree: Tree) => `#tree=${(await encodeTree(tree)).data}`;
const gift = (): Tree => ({ ...seedTree('vi'), id: 'gift', fromName: 'Anh', note: 'Giáng sinh vui nha', editMode: 'view' });
/** Opens the card form the only way there is: Build Tree → Cards on Tree. */
const addCard = (type = '+ 💌 Lời chúc') => {
  fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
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

describe('shared link visit', () => {
  it('greets with the sender, switches to their tab, hides build controls and waits for a tap to play', async () => {
    await visit(await linkTo(gift()));
    await screen.findByRole('dialog', { name: 'Bạn nhận được một cây thông Noel từ Anh' });
    expect(screen.getByText('“Giáng sinh vui nha”')).toBeTruthy();
    expect(selectedTab()).toContain('Cây của Anh');
    expect(screen.queryByRole('button', { name: /Trang trí cây|Gửi lời chúc|Chia sẻ hoặc xuất|Tạo ảnh 3D/ })).toBeNull();
    expect(location.hash).toBe('');
    expect(audioEngine.getSnapshot().playing).toBe(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Mở cây' })); });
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
    expect(screen.queryByRole('button', { name: /Trang trí cây|Kho quà tặng|Chia sẻ hoặc xuất/ })).toBeNull();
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
    expect(screen.getByText('Đã mở 0 / 9 thiệp')).toBeTruthy(); // Open Cards panel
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
    await screen.findByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });
    click('Hủy');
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

    click(/Trang trí cây/);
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

describe('voice notes in the editor', () => {
  class Recorder {
    static isTypeSupported = (x: string) => x.startsWith('audio/webm');
    state = 'inactive';
    ondataavailable?: (e: { data: Blob }) => void;
    onstop?: () => void;
    mimeType: string;
    constructor(public stream: unknown, options: { mimeType: string }) { this.mimeType = options.mimeType; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.ondataavailable!({ data: new DomBlob(['sound']) }); this.onstop!(); }
  }
  const track = { stop: vi.fn() };
  const microphone = (getUserMedia: () => Promise<unknown>) => {
    vi.stubGlobal('MediaRecorder', Recorder);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  };
  const open = async () => {
    await visit();
    addCard();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Voice' } });
  };
  const click = async (name: RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };

  it('does not lose a recording when the card is hung too early, and releases the mic', async () => {
    // jsdom's FileReader only reads its own Blob, not the Node one the link tests need
    vi.stubGlobal('Blob', DomBlob);
    microphone(async () => ({ getTracks: () => [track] }));
    await open();
    await click(/Ghi âm lời nhắn/);
    await click(/Treo lên cây/);
    expect(screen.getByRole('alert').textContent).toContain('dừng ghi âm');
    await click(/Dừng ghi âm/);
    await screen.findByRole('button', { name: /Xóa âm thanh/ });
    expect(track.stop).toHaveBeenCalled();
    await click(/Treo lên cây/);
    await new Promise((r) => setTimeout(r, 350));
    expect((await treeStorage.loadDraft('mine'))!.tree.cards.at(-1)!.audio).toBe(`data:audio/webm;base64,${btoa('sound')}`);
  });

  it('says when permission is denied', async () => {
    microphone(() => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })));
    await open();
    await click(/Ghi âm lời nhắn/);
    expect((await screen.findByRole('alert')).textContent).toContain('từ chối quyền');
  });
});

describe('card management sub-tabs', () => {
  const sub = (name: RegExp) => within(screen.getByRole('tablist', { name: 'Quản lý thiệp' })).getByRole('tab', { name });
  const build = async () => {
    await visit();
    fireEvent.click(screen.getByRole('button', { name: /Trang trí cây/ }));
  };
  const typeList = () => screen.queryByRole('list', { name: 'Loại thiệp' });
  const cardList = () => screen.queryByRole('list', { name: 'Thiệp trên cây' });

  it('shows cards or types, never both, and remembers the choice after editing', async () => {
    await build();
    expect([!!cardList(), !!typeList()]).toEqual([true, false]);
    fireEvent.click(sub(/Loại thiệp/));
    expect([!!cardList(), !!typeList()]).toEqual([false, true]);
    expect(sub(/Loại thiệp/).getAttribute('aria-selected')).toBe('true');
    expect(within(typeList()!).getByText('6 thiệp')).toBeTruthy(); // the sample's wishes
    fireEvent.click(sub(/Thiệp trên cây/));
    fireEvent.click(within(cardList()!).getAllByRole('button', { name: /^Sửa / })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(!!cardList()).toBe(true);
  });

  it('labels both sub-tabs in English too', async () => {
    await build();
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));
    expect(screen.getByRole('tab', { name: /Cards on Tree/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Card Types/ })).toBeTruthy();
  });
});

describe('the one audio of a card', () => {
  const click = async (name: RegExp | string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
  const players = () => document.querySelectorAll('audio[src^="data:"], audio[src^="https://example"]');
  const clock = () => screen.getByTestId('audio-time').textContent;
  const attach = async (url: string) => {
    const input = screen.getByLabelText('Link âm thanh');
    fireEvent.change(input, { target: { value: url } });
    await act(async () => { fireEvent.blur(input); });
  };
  const set = (el: Element, key: 'duration' | 'currentTime', value: number) =>
    Object.defineProperty(el, key, { configurable: true, writable: true, value });
  const compose = async () => {
    await visit();
    addCard();
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Voice' } });
  };

  it('is replaced or removed, never stacked', async () => {
    await compose();
    await attach('https://example.com/a.mp3');
    expect(players()).toHaveLength(1);
    expect(screen.queryByLabelText('Link âm thanh')).toBeNull(); // nothing else to attach with
    await click(/Thay âm thanh/);
    await attach('https://example.com/b.mp3');
    expect([...players()].map((x) => x.getAttribute('src'))).toEqual(['https://example.com/b.mp3']);
    await click(/Xóa âm thanh/);
    expect(players()).toHaveLength(0);
    expect(screen.getByLabelText('Link âm thanh')).toBeTruthy();
  });

  it('shows the recorded length in the composer and on the card when the file reports Infinity', async () => {
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('Blob', DomBlob);
    vi.stubGlobal('MediaRecorder', class {
      static isTypeSupported = () => true;
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable?: (e: { data: Blob }) => void;
      onstop?: () => void;
      constructor(public stream: unknown) {}
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; this.ondataavailable!({ data: new DomBlob(['sound']) }); this.onstop!(); }
    });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    await compose();
    await click(/Ghi âm lời nhắn/);
    now += 7400;
    await click(/Dừng ghi âm/);
    await screen.findByRole('button', { name: /Xóa âm thanh/ });

    const preview = players()[0];
    set(preview, 'duration', Infinity);
    fireEvent.loadedMetadata(preview);
    expect(clock()).toBe('00:00 / 00:07');
    set(preview, 'currentTime', 30);
    fireEvent.timeUpdate(preview);
    expect(clock()).toBe('00:07 / 00:07');

    await click(/Treo lên cây/);
    await new Promise((r) => setTimeout(r, 350));
    expect((await treeStorage.loadDraft('mine'))!.tree.cards.at(-1)!.durationSec).toBeCloseTo(7.4);

    await click(/Kho quà tặng/);
    await act(async () => { fireEvent.click(within(screen.getByRole('region', { name: 'Kho quà tặng' })).getByRole('button', { name: /Voice/ })); });
    expect(players()).toHaveLength(1);
    const onCard = players()[0];
    set(onCard, 'duration', Infinity);
    fireEvent.loadedMetadata(onCard);
    expect(clock()).toBe('00:00 / 00:07');
    set(onCard, 'currentTime', 6.8);
    fireEvent.ended(onCard);
    expect(clock()).toBe('00:07 / 00:07');
    spy.mockRestore();
  });

  it('works out the length of a note that has none stored', async () => {
    await compose();
    await attach('https://example.com/old.webm');
    const el = players()[0] as HTMLAudioElement;
    set(el, 'duration', Infinity);
    set(el, 'currentTime', 0);
    fireEvent.loadedMetadata(el);
    expect(clock()).toBe('00:00 / --:--');
    expect(el.currentTime).toBe(1e101); // jumped ahead to make the browser read to the end
    set(el, 'duration', 12.3);
    fireEvent.durationChange(el);
    expect(el.currentTime).toBe(0);
    expect(clock()).toBe('00:00 / 00:12');
  });
});

describe('reading cards', () => {
  beforeAll(() => vi.stubGlobal('Blob', NodeBlob)); // earlier voice-note tests leave jsdom's Blob in place
  const small = (): Tree => ({ ...gift(), cards: gift().cards.slice(0, 3) });
  const tags = () => [...document.querySelectorAll<HTMLButtonElement>('button[data-state]')];
  const states = () => tags().map((x) => x.dataset.state);
  const card = (title: string) => screen.queryByRole('dialog', { name: title });
  const finale = () => screen.queryByRole('dialog', { name: 'Bất ngờ cuối cùng' });
  const close = () => fireEvent.keyDown(document.body, { key: 'Escape' });
  const arrive = async () => {
    await visit(await linkTo(small()));
    fireEvent.click(await screen.findByRole('button', { name: 'Mở cây' }));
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
    expect(document.querySelector('input[type=file], input[type=url]')).toBeNull();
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
    await screen.findByRole('dialog', { name: 'Cây có thay đổi chưa lưu' });
    click('Hủy');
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
    expect(screen.getByRole('region', { name: 'Trang trí cây' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Thiệp mới' })).toBeTruthy();
    expect(screen.getByLabelText('Địa điểm')).toBeTruthy(); // the chosen type is preselected
    fireEvent.change(screen.getByLabelText('Tiêu đề'), { target: { value: 'Đi chơi' } });
    fireEvent.change(screen.getByLabelText('Lời nhắn'), { target: { value: 'Tối nay nha' } });
    click('Treo lên cây');
    expect(within(screen.getByRole('list', { name: 'Thiệp trên cây' })).getByRole('button', { name: /Đi chơi/, pressed: true })).toBeTruthy();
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
