import test from "node:test";
import assert from "node:assert/strict";
import { jumpNative, localTurns, viewport } from "../client/nativeJump";
const row = (seq: number) => ({
  kind: "user_message",
  text: "再试一次",
  timelineCursor: { seq, epoch: "epoch-a" },
});
function mounted() {
  const state = { data: [row(11), row(14)], start: 1, end: 1 };
  const calls: number[] = [];
  const list = {
    getState: () => state,
    scrollToIndex: async ({ index }: { index: number }) => {
      calls.push(index);
      state.start = index;
      state.end = index;
    },
  };
  const owner = {
    memoizedProps: {
      agentId: "A",
      hasOlderHistory: true,
      onNearHistoryStart: async () => {
        state.data.unshift(row(3));
        return true;
      },
    },
  };
  const view = {
    __internalInstanceHandle: {
      return: {
        memoizedProps: { nativeID: "agent-chat-scroll-native-virtualized" },
        ref: { current: list },
        return: owner,
      },
    },
  };
  const read = () => viewport(view, "A");
  return { read, calls, view, state };
}
test("相同问题按时间线位置区分，不能跨会话", async () => {
  const { read, calls, view } = mounted();
  assert.equal(viewport(view, "B"), undefined);
  const turns = localTurns(read);
  assert.equal(await jumpNative(read, turns[1], () => true), true);
  assert.deepEqual(calls, [0]);
  assert.equal(
    await jumpNative(read, { ...turns[1], epoch: "old" }, () => true),
    false
  );
  assert.deepEqual(calls, [0]);
});
test("补载旧消息后重新找位置，已取消请求不滚动", async () => {
  const { read, calls } = mounted();
  const target = { ...localTurns(read)[0], seq: 3 };
  assert.equal(await jumpNative(read, target, () => false), false);
  assert.equal(await jumpNative(read, target, () => true), true);
  assert.deepEqual(calls, [0]);
});
test("没有落在可视范围时不报告成功", async () => {
  const { read } = mounted();
  read()!.list.scrollToIndex = async () => {};
  assert.equal(await jumpNative(read, localTurns(read)[1], () => true), false);
});
test("折叠工具页不改变首行时继续向前，定位到最早的提问", async () => {
  const { read, calls, state } = mounted();
  let pages = 0;
  const history = () => ({
    ...read()!,
    progress: String(pages),
    older: async () => {
      if (++pages === 2) state.data.unshift(row(1));
      return pages <= 2;
    },
  });
  assert.equal(
    await jumpNative(history, { ...localTurns(read)[0], seq: 1 }, () => true),
    true
  );
  assert.equal(pages, 2);
  assert.deepEqual(calls, [0]);
});
