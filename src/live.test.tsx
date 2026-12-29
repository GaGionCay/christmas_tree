// @vitest-environment jsdom
import 'fake-indexeddb/auto';
// @ts-expect-error the app has no Node type definitions; only this test needs one
import { Blob as NodeBlob } from 'node:buffer';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { markGuideSeen } from './lib/guide';
import { StoreProvider } from './store';
import { seedTree } from './data/seed';
import { treeStorage } from './services/treeStorageService';
import { createLive, fetchLive, projectUrl, pushLive, resetSync, stopLive } from './services/liveShare';
import { addLive, readLive, setOwn } from './lib/liveKeys';
import { createBackup, parseBackup } from './lib/backup';
import { LIVE_LIMIT, prepareLive } from './lib/share';
import type { Tree } from './types';

/** Stands in for the four functions of supabase/live-share.sql and their pings. */
const cloud = vi.hoisted(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co/rest/v1/'); // as often pasted
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  HTMLCanvasElement.prototype.getContext = () => null;
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  HTMLMediaElement.prototype.pause = () => {};
  const rows = new Map<string, { key: string; tree: any; rev: number }>();
  const watchers = new Map<string, Set<() => void>>();
  const state = { offline: false, calls: [] as string[], url: '' };
  const ping = (id: string) => watchers.get(`share:${id}`)?.forEach((fn) => fn());
  const functions: Record<string, (a: any) => unknown> = {
    create_share: ({ p_key, p_tree }) => {
      const id = (rows.size + 1).toString(16).padStart(32, 'a');
      rows.set(id, { key: p_key, tree: structuredClone(p_tree), rev: 1 });
      return id;
    },
    get_share: ({ p_id, p_known }) => {
      const r = rows.get(p_id);
      return r ? { rev: r.rev, tree: r.rev > p_known ? structuredClone(r.tree) : null } : null;
    },
    update_share: ({ p_id, p_key, p_tree }) => {
      const r = rows.get(p_id);
      if (!r || r.key !== p_key) return null;
      Object.assign(r, { tree: structuredClone(p_tree), rev: r.rev + 1 });
      ping(p_id);
      return r.rev;
    },
    delete_share: ({ p_id, p_key }) => {
      if (rows.get(p_id)?.key === p_key) { rows.delete(p_id); ping(p_id); }
      return null;
    },
  };
  const client = {
    rpc: (name: string, args: unknown) => ({
      abortSignal: async () => {
        state.calls.push(name);
        return state.offline ? { data: null, error: { message: 'offline' } } : { data: functions[name](args), error: null };
      },
    }),
    channel: (topic: string) => {
      let fn = () => {};
      const channel = {
        topic,
        on: (_type: string, _filter: unknown, changed: () => void) => { fn = changed; return channel; },
        subscribe: () => { (watchers.get(topic) ?? watchers.set(topic, new Set()).get(topic)!).add(fn); channel.off = () => watchers.get(topic)!.delete(fn); return channel; },
        off: () => {},
      };
      return channel;
    },
    removeChannel: (c: { off: () => void }) => c.off(),
  };
  return { rows, watchers, state, client };
});
vi.mock('@supabase/supabase-js', () => ({ createClient: (url: string) => { cloud.state.url = url; return cloud.client; } }));

/**
 * “Mở cây” on a gift's greeting. The app settles the new tab just after the greeting shows: a person cannot
 * beat that, but a test can, and would have Open Cards switched off again under its click.
 */
const pressOpen = async (name: string | RegExp = 'Mở cây') => {
  const button = await screen.findByRole('button', { name });
  await act(async () => {});
  fireEvent.click(button);
};
beforeAll(() => { vi.stubGlobal('Blob', NodeBlob); });
const wipeDevice = async () => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  markGuideSeen(); // the welcome guide has its own tests
  await new Promise<void>((resolve) => {
    const open = indexedDB.open('merryconnect');
    open.onupgradeneeded = () => { open.result.createObjectStore('trees'); open.result.createObjectStore('draft'); };
    open.onsuccess = () => {
      const tx = open.result.transaction(['draft', 'trees'], 'readwrite');
      tx.objectStore('draft').clear();
      tx.objectStore('trees').clear();
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  });
};
beforeEach(async () => { await wipeDevice(); cloud.rows.clear(); cloud.watchers.clear(); cloud.state.offline = false; cloud.state.calls = []; resetSync(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const visit = async (hash = '') => {
  history.replaceState(null, '', `/${hash}`);
  render(<StoreProvider><App /></StoreProvider>);
  await screen.findAllByRole('tab');
  await act(async () => {});
};
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
const tree = (): Tree => ({ ...seedTree('vi'), id: 'mine-1', title: 'Cây đầu tiên' });
const row = () => [...cloud.rows.values()][0];
const share = async () => {
  await treeStorage.saveDraft(tree(), 'mine');
  await visit();
  click(/^Chia sẻ$/);
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo link trực tiếp' }));
  const input = await screen.findByLabelText<HTMLInputElement>('Địa chỉ link trực tiếp');
  return new URL(input.value).hash;
};

describe('the project address', () => {
  it('loses a trailing slash and /rest/v1, which the library adds itself', async () => {
    const clean = 'https://example.supabase.co';
    for (const pasted of ['', '/', '//', '/rest/v1', '/rest/v1/', '/rest/v1/rest/v1/', '//rest/v1//', '/REST/V1']) expect(projectUrl(` ${clean}${pasted} `)).toBe(clean);
    expect(projectUrl('http://127.0.0.1:54321/')).toBe('http://127.0.0.1:54321');
    await fetchLive('a'.repeat(32));
    expect(cloud.state.url).toBe(clean);
  });
});

describe('a live link, from the sender', () => {
  it('is made once, updated by Save, and ended by Stop sharing', async () => {
    const hash = await share();
    expect(hash).toMatch(/^#live=[0-9a-f]{32}$/);
    expect(hash).not.toContain(row().key);
    fireEvent.keyDown(window, { key: 'Escape' });
    click('Lưu vào Cây đã lưu');
    await screen.findByText('Đã lưu và gửi tới link trực tiếp.');
    expect(row().rev).toBe(2);

    cloud.state.offline = true;
    click('Lưu vào Cây đã lưu');
    await screen.findByText(/link trực tiếp chưa cập nhật/);
    cloud.state.offline = false;

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    click(/^Chia sẻ$/);
    click('Ngừng chia sẻ');
    await screen.findByRole('button', { name: 'Tạo link trực tiếp' });
    expect(cloud.rows.size).toBe(0);
    expect(readLive().own).toEqual({});
  });

  const addCard = (title: string) => {
    fireEvent.click(screen.getAllByRole('button', { name: /Sửa thiệp/ })[0]);
    click('+ 💌 Lời chúc');
    fireEvent.change(screen.getByRole('textbox', { name: /Tiêu đề/ }), { target: { value: title } });
    click('Treo lên cây');
  };
  const titles = () => row().tree.cards.map((c: any) => c.title);
  const updates = () => cloud.state.calls.filter((c) => c === 'update_share').length;
  const settled = (ms = 3000) => screen.findByText('Đã đồng bộ link trực tiếp', {}, { timeout: ms });

  it('sends a new card, then an edit of it, by itself after a pause', async () => {
    await share();
    click('Đóng');
    addCard('Yêu emm');
    screen.getByText('Đang đồng bộ...');
    expect(updates()).toBe(0);
    await waitFor(() => expect(titles()).toContain('Yêu emm'), { timeout: 3000 });
    await settled();
    fireEvent.change(screen.getByRole('textbox', { name: /Tiêu đề/ }), { target: { value: 'Yêu em nhiều' } });
    click('Lưu thay đổi');
    await waitFor(() => expect(titles()).toContain('Yêu em nhiều'), { timeout: 3000 });
    expect(updates()).toBe(2);
    expect(screen.queryByRole('dialog')).toBeNull(); // the Share window was never needed
  });

  it('sends several quick changes once, and nothing when nothing changed', async () => {
    await share();
    click('Đóng');
    click(/^Chia sẻ$/);
    click('Đóng');
    for (const title of ['Một', 'Hai', 'Ba']) addCard(title);
    await settled();
    expect(updates()).toBe(1);
    expect(titles()).toEqual(expect.arrayContaining(['Một', 'Hai', 'Ba']));
  });

  it('never runs two uploads at once, and the latest tree wins', async () => {
    await share();
    click('Đóng');
    const real = cloud.client.rpc;
    let release = () => {};
    let running = 0, most = 0;
    vi.spyOn(cloud.client, 'rpc').mockImplementation((name: string, args: unknown) => ({
      abortSignal: async () => {
        running++;
        most = Math.max(most, running);
        if (name === 'update_share' && !updates()) await new Promise<void>((r) => { release = r; });
        running--;
        return real(name, args).abortSignal();
      },
    }));
    addCard('Một');
    await waitFor(() => expect(running).toBe(1), { timeout: 3000 });
    addCard('Hai');
    addCard('Ba');
    click('Lưu vào Cây đã lưu'); // while the first is still on its way
    release();
    await screen.findByText('Đã lưu và gửi tới link trực tiếp.');
    expect(most).toBe(1);
    expect(updates()).toBe(2);
    expect(titles()).toEqual(expect.arrayContaining(['Một', 'Hai', 'Ba']));
  });

  it('says when a change could not be sent, and sends it on retry', async () => {
    await share();
    click('Đóng');
    cloud.state.offline = true;
    addCard('Lúc mất mạng');
    const retry = await screen.findByRole('button', { name: /Chưa đồng bộ —\s*thử lại/ }, { timeout: 3000 });
    cloud.state.offline = false;
    fireEvent.click(retry);
    await settled();
    expect(titles()).toContain('Lúc mất mạng');
  });

  it('sends nothing again just because the page was reloaded', async () => {
    await share();
    click('Đóng');
    addCard('Một');
    await settled();
    cleanup();
    resetSync();
    await visit();
    await settled();
    expect(updates()).toBe(1);
  });

  it('sends what a closed tab still owed on the next visit', async () => {
    await share();
    click('Đóng');
    addCard('Chưa kịp gửi');
    await waitFor(async () => expect((await treeStorage.loadDraft('mine'))?.tree.cards.map((c) => c.title)).toContain('Chưa kịp gửi'));
    cleanup();
    resetSync(); // the pause never ended
    expect(updates()).toBe(0);
    await visit();
    await waitFor(() => expect(titles()).toContain('Chưa kịp gửi'), { timeout: 3000 });
  });

  it('gives a new device all five cards after Save, then each later change', async () => {
    const four = { ...tree(), cards: Array.from({ length: 4 }, (_, i) => ({ ...tree().cards[0], id: `c${i}`, title: `Thiệp ${i + 1}`, alt: undefined })) };
    const id = (await createLive(four)).id;
    const { key } = readLive().own['mine-1'];
    await treeStorage.saveDraft(four, 'mine');
    await visit();
    fireEvent.click(screen.getAllByRole('button', { name: /Sửa thiệp/ })[0]);
    click('+ 💌 Lời chúc');
    fireEvent.change(screen.getByRole('textbox', { name: /Tiêu đề/ }), { target: { value: 'Yêu emm' } });
    click('Treo lên cây');
    click('Lưu vào Cây đã lưu');
    await waitFor(() => expect(row().tree.cards).toHaveLength(5));

    await wipeDevice(); // a private window: nothing stored
    await visit(`#live=${id}`);
    await pressOpen(/Mở cây|Mở quà|Mở ngay/);
    await waitFor(() => expect(document.querySelectorAll('button[data-hang]')).toHaveLength(5));
    const sixth = { ...row().tree.cards[0], id: 'c6', title: 'Thiệp sáu' };
    await act(async () => { await cloud.client.rpc('update_share', { p_id: id, p_key: key, p_tree: { ...row().tree, cards: [...row().tree.cards, sixth] } }).abortSignal(); });
    await waitFor(() => expect(document.querySelectorAll('button[data-hang]')).toHaveLength(6));
  });

  it('sends nothing for a tree without one', async () => {
    await treeStorage.saveDraft(tree(), 'mine');
    await visit();
    click('Lưu vào Cây đã lưu');
    await screen.findByText('Đã lưu vào Cây đã lưu.');
    expect(cloud.state.calls).toEqual([]);
  });

  it('cannot be changed without its key, and reports a link that has gone', async () => {
    const { id } = await createLive(tree());
    setOwn('mine-1', { id, key: 'f'.repeat(32) });
    expect(await pushLive({ ...tree(), title: 'Của người khác' })).toBe('gone');
    expect(row().tree.title).toBe('Cây đầu tiên');
    expect(readLive().own).toEqual({});
  });

  it('keeps the newest of two quick saves', async () => {
    await createLive(tree());
    const slow = async (src: string) => { await new Promise((r) => setTimeout(r, 20)); return src; };
    const photo = { ...tree(), cards: [{ ...tree().cards[0], image: 'data:image/jpeg;base64,AAAA' }] };
    await Promise.all([pushLive({ ...photo, title: 'cũ' }, slow), pushLive({ ...tree(), title: 'mới' })]);
    expect(row().tree.title).toBe('mới');
  });
});

describe('a live link, for the person it was sent to', () => {
  const sent = async () => {
    const { id } = await createLive(tree());
    const { key } = readLive().own['mine-1'];
    await wipeDevice(); // another device
    const edit = (change: Partial<Tree>) => act(async () => {
      cloud.client.rpc('update_share', { p_id: id, p_key: key, p_tree: { ...row().tree, ...change } }).abortSignal();
    });
    return { id, key, edit, hash: `#live=${id}` };
  };
  const openGift = async (hash: string) => {
    await visit(hash);
    await pressOpen(/Mở cây|Mở quà|Mở ngay/);
  };
  const library = async () => (await treeStorage.list()).filter((m) => m.role === 'received');

  it('updates in place, keeping what was opened and no older copy', async () => {
    const { hash, edit } = await sent();
    await openGift(hash);
    const card = tree().cards[0];
    fireEvent.click(document.querySelector('button[data-hang]')!);
    fireEvent.keyDown(window, { key: 'Escape' });
    await edit({ title: 'Cây đã sửa', cards: row().tree.cards.map((c: any) => (c.id === card.id ? { ...c, title: 'Lời chúc mới' } : c)) });
    await screen.findByRole('heading', { name: 'Cây đã sửa' });
    screen.getByText('Món quà vừa được cập nhật.');
    await waitFor(async () => expect((await library()).map((m) => m.title)).toEqual(['Cây đã sửa']));
    expect(Object.values(JSON.parse(localStorage.getItem('merryconnect.v1.progress')!)).some((p: any) => p.opened.length === 1)).toBe(true);
  });

  it('catches up on the next visit, without the link', async () => {
    const { hash, edit } = await sent();
    await openGift(hash);
    await waitFor(async () => expect((await treeStorage.loadDraft('received'))?.tree.id).toBe('mine-1'));
    cleanup();
    await edit({ title: 'Sửa lúc vắng mặt' });
    await visit();
    await screen.findByRole('heading', { name: 'Sửa lúc vắng mặt' });
    await waitFor(() => expect(readLive().in['mine-1']).toBeDefined());
    // already on disk, so closing the tab now would not bring the older copy back
    expect((await treeStorage.loadDraft('received'))?.tree.title).toBe('Sửa lúc vắng mặt');
  });

  it('still updates a tab after another tab has taken the same update', async () => {
    const { hash, id } = await sent();
    await openGift(hash);
    await waitFor(async () => expect((await treeStorage.loadDraft('received'))?.tree.id).toBe('mine-1'));
    // the sender saves, but the ping does not reach the tab already open
    const stored = cloud.rows.get(id)!;
    Object.assign(stored, { tree: { ...stored.tree, title: 'Bản mới' }, rev: stored.rev + 1 });
    render(<StoreProvider><App /></StoreProvider>); // a second tab, sharing storage, which gets it first
    await waitFor(() => expect(screen.getAllByRole('heading', { name: 'Bản mới' })).toHaveLength(1));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); }); // back to the first tab
    await waitFor(() => expect(screen.getAllByRole('heading', { name: 'Bản mới' })).toHaveLength(2));
  });

  it('brings the gift up to date when the same link is opened again', async () => {
    const { hash, edit } = await sent();
    await openGift(hash);
    cleanup();
    await edit({ title: 'Bản hai' });
    await visit(hash);
    await screen.findByRole('heading', { name: 'Bản hai' });
    expect((await library()).map((m) => m.title)).toEqual(['Bản hai']);
  });

  it('keeps the last copy once sharing stops, and says so to a newcomer', async () => {
    const { id, key, hash } = await sent();
    await openGift(hash);
    await act(async () => { cloud.client.rpc('delete_share', { p_id: id, p_key: key }).abortSignal(); });
    await screen.findByText(/Người gửi đã ngừng chia sẻ/);
    screen.getByRole('heading', { name: 'Cây đầu tiên' });
    expect(readLive().in).toEqual({});
    await wipeDevice();
    await visit(hash);
    await screen.findByText(/đã hết hạn hoặc bị xóa/);
  });
});

describe('keys and photos', () => {
  it('forgets the key of a stopped link only once the server has', async () => {
    await createLive(tree());
    cloud.state.offline = true;
    await expect(stopLive('mine-1')).rejects.toThrow('offline');
    expect(readLive().own['mine-1']).toBeTruthy();
    cloud.state.offline = false;
    await stopLive('mine-1');
    expect(await fetchLive('a'.repeat(32))).toBeNull();
  });

  it('travel in a full backup, never replacing a key already here', async () => {
    const own = { 'mine-1': { id: '1'.repeat(32), key: '2'.repeat(32) } };
    const file = createBackup([], { tab: 'mine', mine: { tree: tree() }, partner: null }, {}, { own, in: { x: { id: '3'.repeat(32), } } });
    const read = parseBackup(JSON.stringify(file));
    expect(read.live?.own).toEqual(own);
    setOwn('mine-1', { id: '4'.repeat(32), key: '5'.repeat(32) });
    addLive(read.live!);
    expect(readLive().own['mine-1'].id).toBe('4'.repeat(32));
    expect(readLive().in.x).toEqual({ id: '3'.repeat(32) });
    expect(parseBackup(JSON.stringify({ ...file, live: { own: { a: { id: 'x', key: 'y' } } } })).live).toEqual({ own: {}, in: {} });
    expect(parseBackup(JSON.stringify({ ...file, live: undefined })).live).toBeUndefined();
  });

  it('shrinks uploaded photos before upload, and leaves out only what cannot fit', async () => {
    const big = `data:image/jpeg;base64,${'A'.repeat(2_000_000)}`;
    const source = { ...tree(), cards: tree().cards.slice(0, 4).map((c) => ({ ...c, image: big })) };
    const shrink = vi.fn(async (_: string, side: number) => `data:image/jpeg;base64,${'B'.repeat(side * 100)}`);
    const small = await prepareLive(source, shrink);
    expect(shrink).toHaveBeenCalledWith(big, 1280, 0.8);
    expect(small.dropped).toBe(0);
    expect(source.cards[0].image).toBe(big);
    const stubborn = await prepareLive(source, async () => null);
    expect(stubborn.dropped).toBe(2);
    expect(JSON.stringify(stubborn.tree).length).toBeLessThanOrEqual(LIVE_LIMIT);
    expect(stubborn.tree.cards.filter((c) => c.imageOmitted)).toHaveLength(2);
  });
});
