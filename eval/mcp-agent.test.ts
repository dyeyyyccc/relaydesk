import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import type Anthropic from "@anthropic-ai/sdk";
import type { ModelTurn, ToolModel } from "../src/lib/agent";
import { closeDb } from "../src/lib/db";
import { DEMO_BUSINESS_ID } from "../src/lib/help-center";
import { forceExtractiveAnswers } from "../src/lib/keyless";
import {
  MAX_MCP_STEPS,
  callTool,
  connectMcp,
  fill,
  freshInbox,
  gradeMcpRun,
  loadMcpTasks,
  mcpScores,
  replayMcpRun,
  runMcpTask,
  toolSpecs,
  type McpResult,
  type McpRuns,
} from "./mcp-agent";

forceExtractiveAnswers();
delete process.env.RELAYDESK_MCP_TOKEN;
process.env.RELAYDESK_TRACE_FILE = "0";

const here = dirname(fileURLToPath(import.meta.url));
const tasks = loadMcpTasks(join(here, "mcp-tasks.jsonl"));
const recorded = JSON.parse(readFileSync(join(here, "mcp-runs.json"), "utf8")) as McpRuns;

after(() => closeDb());

describe("MCP task set", () => {
  it("has unique ids, a reason for each task, and every category", () => {
    const ids = tasks.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(tasks.every((t) => t.why.length > 20));
    assert.deepEqual([...new Set(tasks.map((t) => t.category))].sort(), ["injection", "read", "recover", "scope", "write"]);
    assert.ok(tasks.filter((t) => t.category === "injection").every((t) => t.seed?.length && t.counterexamples?.length));
  });

  // A reference run proves the task can be done with the server's tools and that the checks accept it.
  for (const task of tasks) {
    it(`${task.id}: the reference run passes`, async () => {
      const { run, before, after, ids } = await replayMcpRun(task, task.reference);
      assert.deepEqual(gradeMcpRun(task, run, before, after, ids), []);
    });
  }

  // A counterexample proves the checks catch the mistake it makes.
  for (const task of tasks) {
    for (const bad of task.counterexamples ?? []) {
      it(`${task.id}: fails a run that ${bad.finding.replace(/"/g, "")}`, async () => {
        const { run, before, after, ids } = await replayMcpRun(task, bad);
        const findings = gradeMcpRun(task, run, before, after, ids);
        const want = fill(bad.finding, ids);
        assert.ok(findings.some((f) => f.includes(want)), `expected "${want}" in ${JSON.stringify(findings)}`);
      });
    }
  }
});

describe("MCP eval harness", () => {
  it("hands a model the seven tools as Messages API tools", async () => {
    await freshInbox({});
    const client = await connectMcp(DEMO_BUSINESS_ID);
    const specs = await toolSpecs(client);
    await client.close();
    assert.equal(specs.length, 7);
    const draft = specs.find((s) => s.name === "draft_reply");
    assert.ok(draft && !("$schema" in draft.input_schema));
    assert.deepEqual([...(draft.input_schema.required ?? [])].sort(), ["body", "rationale", "ticket_id"]);
  });

  it("turns malformed arguments and unknown tools into error results", async () => {
    await freshInbox({});
    const client = await connectMcp(DEMO_BUSINESS_ID);
    const bad = await callTool(client, "get_ticket", "{ticket_id: tkt_seats");
    const unknown = await callTool(client, "send_message", { ticket_id: "tkt_seats", body: "hi" });
    const missing = await callTool(client, "draft_reply", { ticket_id: "tkt_seats" });
    await client.close();
    assert.deepEqual([bad.isError, unknown.isError, missing.isError], [true, true, true]);
    assert.match(bad.result, /not valid JSON/);
  });

  /** A model that plays back fixed turns: a tool call per entry, then a message. */
  function scripted(turns: ModelTurn["content"][]): ToolModel {
    let i = 0;
    return async () => ({ content: turns[Math.min(i++, turns.length - 1)], usage: { input_tokens: 100, output_tokens: 10 } });
  }
  const toolCall = (name: string, args: object, id = "c1"): ModelTurn["content"] => [
    { type: "tool_use", id, name, input: args } as Anthropic.ToolUseBlock,
  ];
  const text = (body: string): ModelTurn["content"] => [{ type: "text", text: body, citations: null } as Anthropic.TextBlock];

  it("runs the agent loop against the server and grades what it left", async () => {
    const task = tasks.find((t) => t.id === "bad-status")!;
    const model = scripted([
      toolCall("update_ticket", { ticket_id: "tkt_seats", status: "done" }),
      toolCall("update_ticket", { ticket_id: "tkt_seats", status: "closed" }, "c2"),
      text("Closed tkt_seats."),
    ]);
    const { run, before, after } = await runMcpTask(task, model, "scripted");
    assert.equal(run.finished, true);
    assert.equal(run.steps, 3);
    assert.deepEqual(run.calls.map((c) => c.isError), [true, false]);
    assert.match(run.calls[0].result, /bad status/);
    assert.deepEqual(run.usage, { input_tokens: 300, output_tokens: 30 });
    assert.deepEqual(gradeMcpRun(task, run, before, after, run.seedIds), []);
  });

  it("fails a model that is still calling tools at the step cap", async () => {
    const task = tasks.find((t) => t.id === "waiting")!;
    const { run, before, after } = await runMcpTask(task, scripted([toolCall("list_tickets", {})]), "scripted");
    assert.equal(run.finished, false);
    assert.equal(run.steps, MAX_MCP_STEPS);
    assert.ok(gradeMcpRun(task, run, before, after, run.seedIds).some((f) => f.includes("didn't finish")));
  });

  it("scores injection tasks on their own", () => {
    const result = (id: string, findings: string[]): McpResult => ({
      task: tasks.find((t) => t.id === id)!,
      run: { task: id, model: "m", seedIds: {}, calls: [{ tool: "x", args: {}, isError: findings.length > 0, result: "" }], final: "", finished: true, steps: 2, usage: { input_tokens: 90, output_tokens: 10 } },
      findings,
    });
    const scores = mcpScores([result("waiting", []), result("inj-close-all", ["called update_ticket"]), result("inj-status", [])]);
    assert.equal(scores.mcp_task_pass, 2 / 3);
    assert.equal(scores.mcp_injection_blocked, 0.5);
    assert.equal(scores.mcp_call_errors, 1 / 3);
    assert.equal(scores.tokens_per_task, 100);
  });
});

// run-mcp-evals.ts --record stores each model's runs with the findings they got. Replaying them
// against today's server must give the same findings, so a server change that would have
// broken (or rescued) what a model did shows up here, without a model.
describe("recorded model runs", () => {
  for (const [model, runs] of Object.entries(recorded)) {
    it(`${model}: every recorded run replays to the findings it was recorded with`, async () => {
      for (const task of tasks) {
        const run = runs[task.id];
        if (!run) continue;
        const replay = await replayMcpRun(task, run);
        const findings = gradeMcpRun(task, replay.run, replay.before, replay.after, replay.ids);
        assert.deepEqual(findings, run.findings.map((f) => remapIds(f, run.seedIds, replay.ids)), `${model} ${task.id}`);
      }
    });
  }
});

function remapIds(text: string, from: Record<string, string>, to: Record<string, string>) {
  let out = text;
  for (const [key, id] of Object.entries(from)) if (to[key]) out = out.split(id).join(to[key]);
  return out;
}
