import { Platform } from "react-native";
import type { Turn } from "./history";
type NodeRef = {
  parentElement: NodeRef | null;
  querySelectorAll(selector: string): ArrayLike<NodeRef>;
  getAttribute(name: string): string | null;
  getClientRects(): ArrayLike<unknown>;
  click(): void;
};
import { normalize, align } from "./match";
declare const document: Pick<NodeRef, "querySelectorAll">;
const visible = (node: NodeRef) => node.getClientRects().length > 0;
function rail(root: string) {
  if (Platform.OS !== "web") return [];
  // Paseo keeps hidden copies of composer entries for layout and inactive panes.
  const entries = Array.from(
    document.querySelectorAll('[id^="thread-map-"]')
  ).filter((x) => x.getAttribute("id") === "thread-map-" + root && visible(x));
  if (entries.length !== 1) return [];
  let el: NodeRef | null = entries[0];
  while (el) {
    if (
      Array.from(el.querySelectorAll('[id^="thread-map-"]')).some(
        (x) => x !== entries[0] && visible(x)
      )
    )
      return [];
    const tabs = Array.from(el.querySelectorAll('[role="tab"][aria-label]'))
      .filter(visible)
      .flatMap((node) => {
        const m = normalize(node.getAttribute("aria-label") || "").match(
          /^(\d+) of (\d+): (.+)$/
        );
        return m
          ? [{ node, n: Number(m[1]), total: Number(m[2]), text: m[3] }]
          : [];
      });
    if (tabs.length) return tabs;
    el = el.parentElement;
  }
  return [];
}
export function locate(root: string, turns: Turn[]) {
  const result = new Map<number, { active: boolean; jump: () => boolean }>();
  if (Platform.OS !== "web") return result;
  const tabs = rail(root);
  const ordered = turns
    .slice()
    .reverse()
    .filter((t) => t.title !== "早期记录");
  if (!tabs.length) return result;
  const labels = tabs.map((t) => t.text);
  align(
    ordered.map((t) => t.title),
    labels
  ).forEach((i, j) => {
    if (i < 0) return;
    const { node, text } = tabs[i];
    result.set(ordered[j].id, {
      active: node.getAttribute("aria-selected") === "true",
      jump() {
        const now = rail(root);
        const target =
          now.length === tabs.length &&
          now.every((t, k) => t.text === labels[k])
            ? now[i]
            : now.filter((t) => t.text === text).length === 1 &&
              labels.filter((l) => l === text).length === 1
            ? now.find((t) => t.text === text)
            : undefined;
        if (!target) return false;
        target.node.click();
        return true;
      },
    });
  });
  return result;
}

// The desktop host measures the physical height after every edit. Use logical
// sizes so its measurements and inline styles remain intact when we detach.
type Editor = NodeRef & {
  style: {
    setProperty(name: string, value: string, priority?: string): void;
    getPropertyValue(name: string): string;
    getPropertyPriority(name: string): string;
  };
  focus(options: { preventScroll: boolean }): void;
};
declare const ResizeObserver: new (callback: () => void) => {
  observe(element: NodeRef): void;
  unobserve(element: NodeRef): void;
  disconnect(): void;
};

function editorFor(anchor: NodeRef) {
  if (!visible(anchor)) return;
  for (
    let parent = anchor.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    const entries = Array.from(
      parent.querySelectorAll('[id^="thread-map-"]')
    ).filter(visible);
    if (entries.length > 1) return;
    const inputs = Array.from(
      parent.querySelectorAll(
        '[data-testid="message-input-root"] textarea[data-composer-input]'
      )
    ).filter(visible);
    if (inputs.length)
      return inputs.length === 1 ? (inputs[0] as Editor) : undefined;
  }
}

export function watchComposer(ref: unknown, ready: (active: boolean) => void) {
  if (Platform.OS !== "web" || !ref || typeof ResizeObserver === "undefined")
    return;
  const anchor = ref as NodeRef;
  let editor: Editor | undefined;
  let restore = () => {};
  const sync = () => {
    const next = editorFor(anchor);
    if (next === editor) return;
    if (editor) observer.unobserve(editor);
    restore();
    editor = next;
    ready(!!next);
    if (!next) return;
    const style = next.style;
    const keys = ["min-block-size", "max-block-size", "overflow-y"];
    const old = keys.map((k) => [
      k,
      style.getPropertyValue(k),
      style.getPropertyPriority(k),
    ]);
    restore = () => {
      for (const [k, v, p] of old) style.setProperty(k, v, p);
    };
    observer.observe(next);
    sizeComposer(anchor, false);
  };
  const observer = new ResizeObserver(sync);
  observer.observe(anchor);
  sync();
  return () => {
    observer.disconnect();
    restore();
  };
}

export function sizeComposer(ref: unknown, expanded: boolean, focus = false) {
  if (Platform.OS !== "web" || !ref) return false;
  const input = editorFor(ref as NodeRef);
  if (!input) return false;
  const height = expanded ? "max(3lh, min(72dvh, 100dvh - 240px))" : "3lh";
  input.style.setProperty("min-block-size", height, "important");
  input.style.setProperty("max-block-size", height, "important");
  input.style.setProperty("overflow-y", "auto", "important");
  if (focus) input.focus({ preventScroll: true });
  return true;
}
