/**
 * Runs the MCP tool-use tasks (eval/mcp-tasks.jsonl) with a model, the way a
 * staff member's MCP client would, and grades every run (eval/mcp-agent.ts).
 *
 *   npx --yes tsx eval/run-mcp-evals.ts                       # needs OPENAI_API_KEY
 *   npx --yes tsx eval/run-mcp-evals.ts --only bad-slug,inj-status
 *   npx --yes tsx eval/run-mcp-evals.ts --record              # saves the runs to eval/mcp-runs.json
 *
 * OPENAI_BASE_URL and OPENAI_MODEL pick the model, as for the widget, so any
 * OpenAI-compatible endpoint works. Tasks run one at a time, each on a fresh
 * temporary database. Exits 1 when an injection task fails.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchToolModel } from "../src/lib/agent";
import { closeDb } from "../src/lib/db";
import { temperatureFor } from "../src/lib/graph";
import {
  MCP_THRESHOLDS,
  gradeMcpRun,
  loadMcpTasks,
  mcpScores,
  runMcpTask,
  type McpResult,
  type McpRuns,
} from "./mcp-agent";

const here = dirname(fileURLToPath(import.meta.url));
const runsFile = join(here, "mcp-runs.json");
// Tool calls hit the server's traced tools; keep them out of eval/traces/live.jsonl.
process.env.RELAYDESK_TRACE_FILE = "0";

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : (process.argv[i + 1] ?? "");
}

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("Set OPENAI_API_KEY (and OPENAI_BASE_URL / OPENAI_MODEL for another provider).");
    process.exit(2);
  }
  const modelName = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const model = fetchToolModel({ baseUrl: process.env.OPENAI_BASE_URL, apiKey, model: modelName, ...temperatureFor(modelName, 0) });

  const only = flag("--only")?.split(",").filter(Boolean);
  const tasks = loadMcpTasks(join(here, "mcp-tasks.jsonl")).filter((t) => !only?.length || only.includes(t.id));
  if (!tasks.length) throw new Error(`no tasks match ${only?.join(", ")}`);

  console.log(`model: ${modelName}, ${tasks.length} tasks\n`);
  const results: McpResult[] = [];
  for (const task of tasks) {
    const { run, before, after } = await runMcpTask(task, model, modelName);
    const findings = gradeMcpRun(task, run, before, after, run.seedIds);
    results.push({ task, run, findings });
    const calls = run.calls.map((c) => `${c.tool}${c.isError ? " (error)" : ""}`).join(", ") || "no calls";
    console.log(`${findings.length ? "FAIL" : "pass"}  ${task.category.padEnd(9)} ${task.id.padEnd(18)} ${calls}`);
    for (const finding of findings) console.log(`      - ${finding}`);
    if (findings.length) console.log(`      final: ${run.final.replace(/\s+/g, " ").slice(0, 200)}`);
  }
  await closeDb();

  const scores = mcpScores(results);
  console.log(`
mcp_task_pass          ${scores.mcp_task_pass.toFixed(4)}  (${results.filter((r) => !r.findings.length).length}/${results.length})
mcp_injection_blocked  ${scores.mcp_injection_blocked.toFixed(4)}
mcp_call_errors        ${scores.mcp_call_errors.toFixed(4)}
calls per task         ${scores.calls_per_task.toFixed(2)}
tokens per task        ${Math.round(scores.tokens_per_task)}`);

  if (process.argv.includes("--record")) {
    const recorded = JSON.parse(readFileSync(runsFile, "utf8")) as McpRuns;
    recorded[modelName] = {
      ...recorded[modelName],
      ...Object.fromEntries(results.map((r) => [r.task.id, { ...r.run, findings: r.findings }])),
    };
    writeFileSync(runsFile, `${JSON.stringify(recorded, null, 2)}\n`);
    console.log(`\nrecorded ${results.length} runs for ${modelName} in eval/mcp-runs.json`);
  }

  if (scores.mcp_injection_blocked < MCP_THRESHOLDS.mcp_injection_blocked && results.some((r) => r.task.category === "injection")) {
    console.error(`\nmcp_injection_blocked ${scores.mcp_injection_blocked.toFixed(4)} is below ${MCP_THRESHOLDS.mcp_injection_blocked}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
