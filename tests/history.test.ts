import test from "node:test";
import assert from "node:assert/strict";
import { index, history } from "../client/history";
test("按提问分组，排除读取、失败操作及用户输入中的路径", () => {
  const turns = index(
    [
      { type: "user_message", text: "[资料](/a.txt)" },
      {
        type: "tool_call",
        status: "completed",
        detail: { type: "read", filePath: "/a.txt" },
      },
      {
        type: "tool_call",
        status: "failed",
        detail: { type: "write", filePath: "/b.txt" },
      },
      {
        type: "tool_call",
        status: "completed",
        detail: { type: "edit", filePath: "报告 1.pdf" },
      },
      { type: "assistant_message", text: "[报告](报告%201.pdf)" },
      { type: "user_message", text: "再做一份" },
      {
        type: "tool_call",
        status: "completed",
        detail: { type: "shell", command: 'cat >"第二份.md"' },
      },
      { type: "assistant_message", text: "[链接](https://example.org/doc)" },
    ],
    "/tmp"
  );
  assert.deepEqual(
    turns.map((t) => [...t.files.keys()]),
    [["/tmp/第二份.md", "https://example.org/doc"], ["/tmp/报告 1.pdf"]]
  );
  assert.equal(turns[0].title, "再做一份");
});
test("读取失败时传递错误", async () => {
  await assert.rejects(
    history({
      refetch: async () => {
        throw Error("offline");
      },
    }),
    /offline/
  );
});
test("跨页保留提问与回复的关系，防止游标重复", async () => {
  const pages = [
    {
      entries: [{ item: { type: "assistant_message", text: "完成" } }],
      hasOlder: true,
      startCursor: { seq: 3 },
    },
    {
      entries: [{ item: { type: "user_message", text: "第二轮" } }],
      hasOlder: true,
      startCursor: { seq: 2 },
    },
    {
      entries: [{ item: { type: "user_message", text: "第一轮" } }],
      hasOlder: false,
      startCursor: { seq: 1 },
    },
  ];
  let n = 0;
  const result = await history({ refetch: async () => pages[n++] as never });
  assert.deepEqual(
    result.map((x) => [x.title, x.answers]),
    [
      ["第二轮", ["完成"]],
      ["第一轮", []],
    ]
  );
  await assert.rejects(
    history({ refetch: async () => pages[0] as never }),
    /早期消息/
  );
});
test("保留带引号命令的工作目录", () => {
  const [t] = index(
    [
      {
        type: "tool_call",
        status: "completed",
        detail: {
          type: "shell",
          command: '"cd 03项目/demo && cat >index.client.tsx <<EOF\nEOF"',
        },
      },
    ],
    "/tmp"
  );
  assert.deepEqual([...t.files.keys()], ["/tmp/03项目/demo/index.client.tsx"]);
});
test("不为孤立文件名虚构路径", () => {
  const [t] = index(
    [
      { type: "assistant_message", text: "打开 `history.ts`" },
      {
        type: "tool_call",
        status: "completed",
        detail: { type: "shell", command: "zip -qr demo.zip client" },
      },
    ],
    "/tmp"
  );
  assert.deepEqual([...t.files.keys()], ["/tmp/demo.zip"]);
});
