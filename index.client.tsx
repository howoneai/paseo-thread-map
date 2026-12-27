import { locate, watchComposer, sizeComposer } from "./client/web";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import {
  usePaseo,
  useComposers,
  openExternalUrl,
  type PluginClientContext,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { history, type Turn } from "./shared/history";

import { jumpNative, localTurns, viewport } from "./client/nativeJump";
import { directory } from "./shared/directory";

export default function contribute(client: PluginClientContext) {
  const english: Record<string, string> = {
    对话目录与产物: "Thread Map",
    目录: "Thread Map",
    上一轮: "Previous",
    下一轮: "Next",
    更新中: "Updating",
    展开: "Expand",
    收起输入框: "Collapse composer",
    展开输入框: "Expand composer",
    "正在定位原消息…": "Finding message…",
    "未能定位原消息，已打开回看。":
      "Could not locate the original message. Showing the saved turn.",
    回看: "Read",
    跳转: "Jump",
    跳到原文: "Jump to turn",
    "‹ 返回目录": "‹ Back",
    "对话 ": "Turns ",
    "产物 ": "Outputs ",
    刷新: "Reload",
    收起: "Close",
    搜索文件名或路径: "Search filenames or paths",
    搜索提问或回复: "Search prompts or replies",
    "正在读取对话…": "Loading conversation…",
    暂无文字回复: "No text reply yet",
    没有匹配结果: "No matches",
    还没发现文件或链接: "No files or links found",
    暂无对话: "No messages yet",
    回复链接: "Link",
    回复提及: "Mention",
    写入: "Written",
    修改: "Edited",
    压缩包: "Archive",
    复制: "Copied",
    命令输出: "Shell output",
    早期记录: "Earlier activity",
    附件消息: "Attachment",
  };
  const tr = (s: string) =>
    client.i18n.locale.startsWith("zh")
      ? s
      : Object.hasOwn(english, s)
      ? english[s]
      : s;
  const cache = new Map<string, Turn[]>();
  const native = Platform.OS !== "web";
  const anchors = new Map<string, Set<View>>();
  function Anchor({ agentId }: { agentId: string }) {
    const ref = React.useRef<View>(null);
    React.useLayoutEffect(() => {
      const view = ref.current;
      if (!view) return;
      const group = anchors.get(agentId) ?? new Set<View>();
      group.add(view);
      anchors.set(agentId, group);
      return () => {
        group.delete(view);
        if (!group.size) anchors.delete(agentId);
      };
    }, [agentId]);
    return (
      <View
        ref={ref}
        collapsable={false}
        pointerEvents="none"
        style={{ height: 0 }}
      />
    );
  }
  function Directory({
    agentId,
    workspaceId,
    theme,
    close,
  }: PluginComposerPillPopoverProps) {
    const api = usePaseo(),
      c = theme.colors;
    const key = JSON.stringify([workspaceId, agentId]);
    const read = () => {
      const group = anchors.get(agentId);
      return group?.size === 1 ? viewport([...group][0], agentId) : undefined;
    };
    const ticket = React.useRef(0);
    const [moving, move] = useState(false);
    useEffect(
      () => () => {
        ticket.current++;
      },
      [key]
    );
    const initial = () => cache.get(key) ?? (native ? localTurns(read) : []);
    const [turns, set] = useState<Turn[]>(initial),
      [query, search] = useState(""),
      [files, show] = useState(false);
    const [current, select] = useState<Turn>(),
      [revision, refresh] = useState(0);
    const [busy, loading] = useState(true),
      [error, fail] = useState("");
    useEffect(() => {
      let dead = false;
      loading(true);
      fail("");
      select(undefined);
      set(initial());
      client
        .rpc(directory, { agentId })
        .then((rows) => rows.map((t) => ({ ...t, files: new Map(t.files) })))
        .catch(() =>
          dead ? [] : history(api.agents.ref(agentId).timeline, () => dead)
        )
        .then((data) => {
          if (dead) return;
          select(
            (old) =>
              old &&
              data.find((t) =>
                old.seq != null
                  ? t.seq === old.seq && t.epoch === old.epoch
                  : t.id === old.id && t.title === old.title
              )
          );
          set(data);
          cache.delete(key);
          if (JSON.stringify(data).length < 1500000) cache.set(key, data);
          if (cache.size > 4) cache.delete(cache.keys().next().value!);
        })
        .catch((e) => {
          if (!dead) fail(String(e));
        })
        .finally(() => {
          if (!dead) loading(false);
        });
      return () => {
        dead = true;
      };
    }, [agentId, revision, api, key]);
    const all = new Map<string, string>();
    for (const t of turns)
      for (const [p, s] of t.files) if (!all.has(p)) all.set(p, s);
    const match = (s: string) =>
      s.toLowerCase().includes(query.trim().toLowerCase());
    const button = (label: string, press: () => void, active = false) => (
      <Pressable onPress={press} hitSlop={4} style={{ paddingVertical: 7 }}>
        <Text
          style={{
            fontSize: 14,
            color: active ? c.foreground : c.foregroundMuted,
            fontWeight: active ? "700" : "400",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
    async function open(path: string) {
      try {
        if (/^https?:\/\//i.test(path)) await openExternalUrl(path);
        else
          client
            .workspaceLayout(workspaceId)
            .open({ panelId: "paseo/file", params: { path } });
        close();
      } catch (e) {
        fail(String(e));
      }
    }
    const rows =
      !current && !files
        ? []
        : [...(current?.files || all)]
            .filter(([p]) => current || match(p))
            .map(([path, source]) => (
              <Pressable
                key={path}
                onPress={() => open(path)}
                style={({ pressed }) => ({
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: pressed ? c.surface2 : c.surface1,
                  marginBottom: 5,
                })}
              >
                <Text
                  style={{
                    color: c.foreground,
                    fontWeight: "600",
                    fontSize: 14,
                  }}
                >
                  {path.split("/").pop() || path}
                </Text>
                <Text
                  numberOfLines={2}
                  ellipsizeMode="middle"
                  style={{
                    color: c.foregroundMuted,
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  {tr(source)} · {path}
                </Text>
              </Pressable>
            ));
    const [targets, update] = useState<ReturnType<typeof locate>>(new Map());
    useEffect(() => {
      if (native) return;
      const scan = () => {
        const next = locate(agentId, turns);
        update((prev) =>
          prev.size === next.size &&
          Array.from(next).every(([id, t]) => prev.get(id)?.active === t.active)
            ? prev
            : next
        );
      };
      scan();
      const timer = setInterval(scan, 600);
      return () => clearInterval(timer);
    }, [turns, agentId]);
    const jump = (t: Turn) => {
      if (native) {
        const task = ++ticket.current;
        const active = () => ticket.current === task;
        move(true);
        fail("");
        jumpNative(read, t, active)
          .catch(() => false)
          .then((ok) => {
            if (!active()) return;
            move(false);
            if (ok) {
              close();
              return;
            }
            fail(tr("未能定位原消息，已打开回看。"));
            select(t);
          });
        return;
      }
      const dest = locate(agentId, turns).get(t.id);
      if (!dest) {
        select(t);
        return;
      }
      close();
      setTimeout(() => {
        if (!dest.jump()) locate(agentId, turns).get(t.id)?.jump();
      }, 180);
    };
    const questions =
      current || files
        ? []
        : turns
            .slice()
            .reverse()
            .filter((t) => match(t.title) || t.answers.some(match))
            .map((t) => {
              const target = targets.get(t.id);
              return (
                <View
                  key={t.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: target?.active
                      ? c.surface2
                      : "transparent",
                    borderRadius: 8,
                    paddingRight: 8,
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      (native || target ? tr("跳转") : tr("回看")) +
                      " " +
                      (t.id + 1)
                    }
                    onPress={() => jump(t)}
                    style={({ pressed }) => ({
                      flex: 1,
                      padding: 10,
                      borderRadius: 8,
                      backgroundColor: pressed ? c.surface1 : "transparent",
                    })}
                  >
                    <Text
                      numberOfLines={2}
                      style={{
                        color: c.foreground,
                        fontSize: 15,
                        lineHeight: 22,
                        fontWeight: target?.active ? "600" : "400",
                      }}
                    >
                      {t.title}
                    </Text>
                  </Pressable>
                  {button(tr("回看"), () => {
                    ticket.current++;
                    move(false);
                    fail("");
                    select(t);
                  })}
                </View>
              );
            });
    const position = current ? turns.indexOf(current) : -1;
    return (
      <View
        style={{ padding: 12, maxHeight: 480, width: 364, maxWidth: "100%" }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          {current ? (
            <>
              {button(
                tr("‹ 返回目录"),
                () => {
                  select(undefined);
                  fail("");
                },
                true
              )}
              {native &&
                position >= 0 &&
                position + 1 < turns.length &&
                button(tr("上一轮"), () => select(turns[position + 1]))}
              {native &&
                position > 0 &&
                button(tr("下一轮"), () => select(turns[position - 1]))}
              {targets.has(current.id) &&
                button(tr("跳到原文"), () => jump(current), true)}
            </>
          ) : (
            <>
              {button(tr("对话 ") + turns.length, () => show(false), !files)}
              {button(tr("产物 ") + all.size, () => show(true), files)}
            </>
          )}
          <View style={{ flex: 1 }} />
          {!current &&
            button(busy ? tr("更新中") : tr("刷新"), () =>
              refresh((v) => v + 1)
            )}
          {button(tr("收起"), close)}
        </View>
        {!current && (
          <TextInput
            value={query}
            onChangeText={search}
            placeholder={files ? tr("搜索文件名或路径") : tr("搜索提问或回复")}
            placeholderTextColor={c.foregroundMuted}
            style={{
              backgroundColor: c.surface1,
              color: c.foreground,
              padding: 9,
              borderRadius: 7,
              marginVertical: 8,
            }}
          />
        )}
        {moving && (
          <Text style={{ color: c.foregroundMuted }}>
            {tr("正在定位原消息…")}
          </Text>
        )}
        {!!error && (
          <Text selectable style={{ color: c.foreground }}>
            {error}
          </Text>
        )}
        <ScrollView
          key={current?.id ?? String(files)}
          style={{ flexShrink: 1 }}
        >
          {busy && !turns.length ? (
            <Text style={{ color: c.foregroundMuted }}>
              {tr("正在读取对话…")}
            </Text>
          ) : current ? (
            <>
              <Text
                selectable
                style={{
                  fontWeight: "600",
                  fontSize: 16,
                  lineHeight: 24,
                  color: c.foreground,
                  marginVertical: 12,
                }}
              >
                {current.title}
              </Text>
              {rows}
              {current.answers.map((a, i) => (
                <Text
                  selectable
                  key={i}
                  style={{
                    color: c.foreground,
                    fontSize: 14,
                    lineHeight: 22,
                    marginVertical: 7,
                  }}
                >
                  {a}
                </Text>
              ))}
              {!current.answers.length && (
                <Text style={{ color: c.foregroundMuted }}>
                  {tr("暂无文字回复")}
                </Text>
              )}
            </>
          ) : (files ? rows : questions).length ? (
            files ? (
              rows
            ) : (
              questions
            )
          ) : (
            <Text style={{ padding: 12, color: c.foregroundMuted }}>
              {query
                ? tr("没有匹配结果")
                : files
                ? tr("还没发现文件或链接")
                : tr("暂无对话")}
            </Text>
          )}
        </ScrollView>
      </View>
    );
  }
  function CollapseWhenCleared({
    agentId,
    collapse,
  }: {
    agentId: string;
    collapse: () => void;
  }) {
    const hasText = !!useComposers({ agentId })[0]?.prompt;
    const previous = React.useRef(hasText);
    useEffect(() => {
      if (previous.current && !hasText) collapse();
      previous.current = hasText;
    }, [hasText, collapse]);
    return null;
  }
  function Entry({
    openPopover,
    theme,
    agentId,
    layout,
  }: PluginComposerPillItemProps) {
    const ref = React.useRef<View>(null);
    const [active, ready] = useState(false);
    const [expanded, setExpanded] = useState(false);
    useEffect(() => {
      ready(false);
      setExpanded(false);
      if (!layout.compact)
        return watchComposer(ref.current, (available) => {
          ready(available);
          setExpanded(false);
        });
    }, [agentId, layout.compact]);
    const label = {
      color: theme.colors.foregroundMuted,
      fontSize: theme.fontSize?.sm ?? 13,
    };
    const padding = { paddingHorizontal: 7, paddingVertical: 4 };
    return (
      <View
        ref={ref}
        nativeID={"thread-map-" + agentId}
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: theme.colors.surface1,
          borderRadius: 6,
        }}
      >
        {expanded && (
          <CollapseWhenCleared
            agentId={agentId}
            collapse={() => {
              sizeComposer(ref.current, false);
              setExpanded(false);
            }}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("对话目录与产物")}
          onPress={() => openPopover(Directory)}
          style={padding}
        >
          <Text style={label}>☰ {tr("目录")}</Text>
        </Pressable>
        {active && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? tr("收起输入框") : tr("展开输入框")}
            accessibilityState={{ expanded }}
            onPress={() => {
              if (sizeComposer(ref.current, !expanded, true))
                setExpanded(!expanded);
            }}
            style={padding}
          >
            <Text style={label}>{expanded ? tr("收起") : tr("展开")}</Text>
          </Pressable>
        )}
      </View>
    );
  }
  const footer =
    native && client.addChatFooterItem?.({ id: "anchor", Component: Anchor });
  const entry = client.addComposerPillItem({
    id: "directory",
    title: tr("对话目录与产物"),
    Component: Entry,
  });
  return () => {
    entry();
    if (footer) footer();
    anchors.clear();
    cache.clear();
  };
}
