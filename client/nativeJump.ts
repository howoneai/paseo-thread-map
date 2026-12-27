import type { Turn } from "../shared/history";

type Row = {
  kind: string;
  text?: string;
  timelineCursor?: { seq: number; epoch: string };
};
type List = {
  getState(): {
    data: Row[];
    start: number;
    end: number;
    scrollLength?: number;
  };
  scrollToIndex(options: {
    index: number;
    viewPosition: number;
    viewOffset: number;
    animated: boolean;
  }): Promise<unknown>;
};
type Fiber = {
  return?: Fiber;
  alternate?: Fiber;
  stateNode?: { current?: Fiber };
  ref?: { current?: List };
  memoizedProps?: {
    nativeID?: string;
    agentId?: string;
    onNearHistoryStart?: () => Promise<boolean>;
    olderHistoryProgressKey?: string;
    hasOlderHistory?: boolean;
    isLoadingOlderHistory?: boolean;
  };
};

// Paseo 0.22 exposes the chat footer but no native scroll command. Restrict
// this adapter to its owning viewport and re-read the committed branch each time.
export function viewport(view: unknown, agent: string) {
  const start = (view as { __internalInstanceHandle?: Fiber } | null)
    ?.__internalInstanceHandle;
  if (!start) return;
  let root = start;
  while (root.return) root = root.return;
  let node: Fiber | undefined =
    root.stateNode?.current === root.alternate && root.alternate
      ? start.alternate
      : start;
  let list: List | undefined;
  for (; node; node = node.return) {
    const p = node.memoizedProps;
    if (!p) continue;
    const ref = node.ref?.current;
    if (
      p.nativeID === "agent-chat-scroll-native-virtualized" &&
      typeof ref?.getState === "function" &&
      typeof ref.scrollToIndex === "function"
    )
      list = ref;
    if (list && p.onNearHistoryStart && p.agentId === agent)
      return {
        list,
        older: p.onNearHistoryStart,
        progress: p.olderHistoryProgressKey,
        more: p.hasOlderHistory,
        loading: p.isLoadingOlderHistory,
      };
  }
}
type Read = () => ReturnType<typeof viewport>;
export function localTurns(read: Read): Turn[] {
  try {
    const out: Turn[] = [];
    for (const r of read()?.list.getState().data ?? []) {
      if (r.kind === "user_message" && r.timelineCursor) {
        out.push({
          id: out.length,
          seq: r.timelineCursor.seq,
          epoch: r.timelineCursor.epoch,
          title: r.text?.trim() || "附件消息",
          files: new Map(),
          answers: [],
        });
      } else if (r.kind === "assistant_message" && r.text)
        out.at(-1)?.answers.push(r.text);
    }
    return out.reverse();
  } catch {
    return [];
  }
}
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
async function bounded<T>(work: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<undefined>((done) => {
        timer = setTimeout(() => done(undefined), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
export async function jumpNative(read: Read, t: Turn, active: () => boolean) {
  if (t.seq == null || !t.epoch) return false;
  const match = (r: Row) =>
    r.kind === "user_message" &&
    r.timelineCursor?.seq === t.seq &&
    r.timelineCursor?.epoch === t.epoch;
  const deadline = Date.now() + 20000;
  let retries = 0;
  while (active() && Date.now() < deadline) {
    const host = read();
    if (!host) return false;
    const { data, scrollLength } = host.list.getState();
    const index = data.findIndex(match);
    if (index >= 0) {
      if (++retries > 3) return false;
      await bounded(
        host.list.scrollToIndex({
          index,
          viewPosition: 0,
          viewOffset: Math.min(180, (scrollLength ?? 600) * 0.23),
          animated: false,
        }),
        1200
      );
      await wait(100);
      if (!active()) return false;
      const landed = read()?.list.getState();
      if (!landed) return false;
      const at = landed.data.findIndex(match);
      if (at >= 0 && at >= landed.start && at <= landed.end) return true;
      continue;
    }
    const first = data.find((r) => r.timelineCursor)?.timelineCursor;
    if (!host.more || (first && first.epoch !== t.epoch)) return false;
    if (host.loading) {
      await wait(70);
      continue;
    }
    const loaded = await bounded(host.older(), 10000);
    if (!loaded) return false;
    // A resolved page may precede React's commit. Never request the same window twice.
    let changed = false;
    for (let i = 0; i < 60 && active(); i++) {
      await wait(35);
      const next = read();
      const now = next?.list
        .getState()
        .data.find((r) => r.timelineCursor)?.timelineCursor;
      if (
        next &&
        (next.progress !== host.progress ||
          !next.more ||
          (now && (!first || now.seq < first.seq)))
      ) {
        changed = true;
        break;
      }
    }
    if (!changed) return false;
  }
  return false;
}
