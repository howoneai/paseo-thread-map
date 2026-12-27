import { align } from "../client/match";
import test from "node:test";
import assert from "node:assert/strict";
test("live updates and missing tabs", () => {
  assert.deepEqual(align(["A", "B"], ["A", "B", "C"]), [0, 1]);
  assert.deepEqual(align(["A", "B", "C"], ["A", "other", "C"]), [0, -1, 2]);
  assert.deepEqual(align(["A", "B", "C"], ["B", "C"]), [-1, 0, 1]);
});
test("ambiguous duplicates are skipped unless order is conclusive", () => {
  assert.deepEqual(align(["ok", "ok", "C"], ["ok", "C"]), [-1, -1, 1]);
  assert.deepEqual(align(["ok", "ok"], ["ok", "ok"]), [0, 1]);
});
