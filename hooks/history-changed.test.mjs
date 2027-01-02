import assert from "node:assert/strict";
import { test } from "node:test";
import { deferred, renderSession, sessionRead } from "./__fixtures__/agent-session-harness.mjs";

// The session has one branch for every page showing it. A switch in another page, or its `!`
// command, is no run, whose end would have this page read the session.

const user = (content) => ({ role: "user", content, timestamp: 1 });
const branch = (...texts) => ({ context: { messages: texts.map(user), entryIds: texts } });
const shown = (session) => session.hook.result.messages.map(({ content }) => content);

test("a branch switched in another page shows here", async (t) => {
  const session = await renderSession(t, { server: { read: (sid) => sessionRead(sid, { ...branch("first", "second"), snapshotRevision: "r1" }) } });
  assert.deepEqual(shown(session), ["first", "second"]);
  session.server.read = (sid) => sessionRead(sid, { ...branch("first"), snapshotRevision: "r2" });
  await session.emit({ type: "history_changed" });
  assert.deepEqual(shown(session), ["first"]);
});

test("a page with a run or a command of its own leaves the read to its end", async (t) => {
  const command = deferred();
  const session = await renderSession(t, { server: { commands: { bash: () => command.promise } } });
  const reads = () => session.requests.filter(({ url }) => url.startsWith("/api/sessions/s1?")).length;
  const before = reads();
  void session.hook.result.handleSend("!ls");
  await session.step();
  await session.emit({ type: "history_changed" });
  assert.equal(reads(), before);
  command.resolve({ output: "", exitCode: 0 });
  await session.step();
  assert.equal(reads(), before + 1);

  await session.emit({ type: "agent_start" }, { type: "history_changed" });
  assert.equal(reads(), before + 1);
});
