// Connects a phone number's conversation to a Managed Agents session and runs one turn at a time.
import Anthropic from "@anthropic-ai/sdk";
import { SHOP } from "./shop.js";
import { runTool } from "./tools.js";

const client = new Anthropic();
const { AGENT_ID, ENVIRONMENT_ID } = process.env;

const SESSION_IDLE_MS = 3 * 60 * 60 * 1000;   // after 3 quiet hours a new conversation starts fresh
const TURN_TIMEOUT_MS = 90 * 1000;
const SESSION_BUDGET_CENTS = process.env.SESSION_BUDGET_CENTS || "300"; // hard cap per conversation ($3.00)

export const FALLBACK = `Sorry, I'm having trouble right now. Please call or text ${SHOP.phone} and we'll get you booked.`;

// key ("sms:+1555..." / "call:+1555...") -> { sessionId, lastUsed }
const conversations = new Map();
// key -> promise of the turn in progress, so one number's messages run in order
const queues = new Map();

function systemLine(phone, channel) {
  const now = new Date().toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  return `[${channel === "call" ? "Phone call (spoken)" : "Text message"} from ${phone}. Now: ${now} (${SHOP.timezone}).]`;
}

async function sessionFor(key) {
  const c = conversations.get(key);
  if (c?.sessionId && Date.now() - c.lastUsed < SESSION_IDLE_MS) return c;
  const session = await client.beta.sessions.create({
    agent: AGENT_ID,
    environment_id: ENVIRONMENT_ID,
    title: key.replace(/\d(?=\d{4})/g, "•"),
    budget: { type: "limit", max_list_cost: { amount: SESSION_BUDGET_CENTS, currency: "USD" } },
  });
  const fresh = { sessionId: session.id, lastUsed: Date.now() };
  conversations.set(key, fresh);
  return fresh;
}

// Sends one customer message and returns the agent's reply text. ctx.endCall is set if the agent hangs up.
async function runTurn(sessionId, text, ctx) {
  const stream = await client.beta.sessions.events.stream(sessionId); // stream first, then send
  await client.beta.sessions.events.send(sessionId, {
    events: [{ type: "user.message", content: [{ type: "text", text }] }],
  });

  const replies = [];
  const seen = new Set();
  for await (const event of stream) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);

    if (event.type === "agent.message") {
      for (const block of event.content) if (block.type === "text") replies.push(block.text);
    } else if (event.type === "agent.custom_tool_use") {
      let result;
      try {
        result = await runTool(event.name, event.input, ctx);
      } catch (err) {
        console.error(`Tool ${event.name} failed:`, err);
        result = { error: "That didn't work. Offer an owner callback if it keeps failing." };
      }
      await client.beta.sessions.events.send(sessionId, {
        events: [{ type: "user.custom_tool_result", custom_tool_use_id: event.id, content: [{ type: "text", text: JSON.stringify(result) }] }],
      });
    } else if ((event.type === "agent.tool_use" || event.type === "agent.mcp_tool_use") && event.evaluated_permission === "ask") {
      // No built-in tools are enabled, but if one ever asks, nobody is watching: deny.
      await client.beta.sessions.events.send(sessionId, {
        events: [{ type: "user.tool_confirmation", tool_use_id: event.id, result: "deny" }],
      });
    } else if (event.type === "session.status_idle") {
      if (event.stop_reason?.type === "requires_action") continue; // waiting on our tool result
      if (event.stop_reason?.type === "budget_reached") ctx.budgetReached = true;
      break;
    } else if (event.type === "session.status_terminated") {
      ctx.terminated = true;
      break;
    }
  }
  return replies.join("\n").trim();
}

// Public entry point. Messages from the same number are handled strictly in order.
export function chat(phone, channel, message, ctx = {}) {
  const key = `${channel}:${phone}`;
  Object.assign(ctx, { phone, channel, endCall: false });

  const job = (queues.get(key) || Promise.resolve()).then(async () => {
    if (!AGENT_ID || !ENVIRONMENT_ID) return FALLBACK;
    try {
      const convo = await sessionFor(key);
      convo.lastUsed = Date.now();
      const reply = await Promise.race([
        runTurn(convo.sessionId, `${systemLine(phone, channel)}\n${message}`, ctx),
        new Promise((_, reject) => setTimeout(() => reject(new Error("turn timed out")), TURN_TIMEOUT_MS)),
      ]);
      if (ctx.budgetReached || ctx.terminated) conversations.delete(key); // next message starts a new session
      return reply || FALLBACK;
    } catch (err) {
      console.error(`Assistant error for ${key}:`, err);
      conversations.delete(key);
      return FALLBACK;
    }
  });
  const tail = job.catch(() => {});
  queues.set(key, tail);
  tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
  return job;
}
