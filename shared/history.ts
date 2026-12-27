// Keep the shared module installable without a local SDK checkout.
type Cursor = { epoch: string; seq: number };
type TimelineReader = {
  refetch(options: { limit: number; direction?: "before"; cursor?: Cursor }): Promise<{
    epoch: string;
    error?: string | null;
    staleCursor?: boolean;
    hasOlder: boolean;
    startCursor?: Cursor | null;
    agent?: { cwd?: string | null } | null;
    entries: { item: Item; seqEnd: number }[];
  }>;
};
export type Turn = {
  seq?: number;
  epoch?: string;
  id: number;
  title: string;
  answers: string[];
  files: Map<string, string>;
};
export async function history(
  t: TimelineReader,
  cancelled = () => false,
  limit = 100
) {
  let page = await t.refetch({ limit });
  const epoch = page.epoch;
  const pages = [];
  while (true) {
    if (cancelled()) return [];
    if (page.epoch !== epoch || page.error || page.staleCursor)
      throw Error(page.error || "历史已变化，请刷新");
    pages.push(page.entries);
    if (!page.hasOlder) break;
    const cursor = page.startCursor;
    if (!cursor) throw Error("历史分页缺少位置");
    page = await t.refetch({ direction: "before", cursor, limit });
    if (page.startCursor && page.startCursor.seq >= cursor.seq)
      throw Error("无法继续读取早期消息");
  }
  return index(
    pages
      .reverse()
      .flat()
      .map((e) =>
        e.item.type === "user_message"
          ? { ...e.item, seq: e.seqEnd, epoch }
          : e.item
      ),
    page.agent?.cwd || ""
  );
}
type Item = {
  seq?: number;
  epoch?: string;
  type: string;
  text?: string;
  status?: string;
  detail?: { type: string; filePath?: string; command?: string; cwd?: string };
};
export function index(items: Item[], cwd = "") {
  const turns: Turn[] = [];
  let turn: Turn | undefined;
  for (const i of items) {
    if (i.type === "user_message" || !turn) {
      turn = {
        seq: i.seq,
        epoch: i.epoch,
        id: turns.length,
        title:
          i.type === "user_message" ? i.text?.trim() || "附件消息" : "早期记录",
        answers: [],
        files: new Map(),
      };
      turns.push(turn);
    }
    function add(raw: string, source: string, base = cwd) {
      let path = raw
        .trim()
        .replace(/^file:\/\//, "")
        .replace(/#L\d+.*$|:\d+(:\d+)?$/, "");
      try {
        path = decodeURIComponent(path);
      } catch {}
      if (!path || (/^[a-z]+:/i.test(path) && !/^https?:\/\//i.test(path)))
        return;
      if (!/^(https?:\/\/|\/)/i.test(path) && base)
        path = base + "/" + path.replace(/^\.\//, "");
      turn!.files.set(path, source);
    }
    if (i.type === "assistant_message" && i.text) {
      turn.answers.push(i.text);
      for (const m of i.text.matchAll(
        /\]\((<[^>]+>|[^\n()]+(?:\([^()]*\)[^\n()]*)*)\)|`([^`\n]+\.[a-z0-9]{1,10})`/gi
      )) {
        if (m[1]) add(m[1].replace(/^<|>$/g, ""), "回复链接");
        else if (
          m[2].includes("/") &&
          (!/\s/.test(m[2]) || m[2].startsWith("/"))
        )
          add(m[2], "回复提及");
      }
    }
    const d = i.detail;
    if (i.type === "tool_call" && i.status === "completed" && d) {
      if ((d.type === "write" || d.type === "edit") && d.filePath)
        add(d.filePath, d.type === "write" ? "写入" : "修改");
      if (d.type === "shell" && d.command) {
        let base = d.cwd || cwd;
        for (let line of d.command.split("\n")) {
          line = line.replace(/^["'](?=cd |cat |cp )/, "");
          const cd = line.match(/^\s*cd\s+([^ &;]+)\s*(?:&&|;|$)/);
          if (cd) base = cd[1].startsWith("/") ? cd[1] : base + "/" + cd[1];
          const archive = line.match(
            /(?:^|&&|;)\s*zip\s+(?:-\w+\s+)*([^\s]+\.zip)\s/
          );
          if (archive) add(archive[1], "压缩包", base);
          const copy = line.match(
            /(?:^|&&|;)\s*cp\s+([^\s]+)\s+([^\s;]+)(?:;|$)/
          );
          if (copy)
            add(
              copy[2] === "." ? copy[1].split("/").pop()! : copy[2],
              "复制",
              base
            );
          const m = line.match(
            /(?:^|&&|;)\s*(?:cat|sed\s+[^>]+|echo\s+[^>]+|printf\s+[^>]+)\s*>>?\s*(?:"([^"]+)"|'([^']+)'|([^\s<;&|]+))/
          );
          const path = m && (m[1] || m[2] || m[3]);
          if (path && !/[$*]|^\/dev\//.test(path)) add(path, "命令输出", base);
        }
      }
    }
  }
  return turns
    .filter((t) => t.title !== "早期记录" || t.answers.length || t.files.size)
    .reverse();
}
