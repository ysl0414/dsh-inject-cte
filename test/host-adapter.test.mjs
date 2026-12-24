import test from "node:test";
import assert from "node:assert/strict";
import { apply } from "../src/index.js";

// 最小化的宿主上下文：只实现 apply 用到的服务；get() 模拟 Cordis 0.3 的 ctx.get。
function fakeHost(services, agents) {
  const sections = [];
  const ctx = {
    fiber: {},
    logger: { warn() {} },
    commands: { register: () => () => {} },
    on() {},
    effect(fn) { return fn(); },
    get(name) { return services[name]; },
    inject(_deps, callback) {
      callback({
        logger: { warn() {} },
        on() {},
        effect(fn) { return fn(); },
        settings: { configure() {} },
        webServer: { register() {} },
        connection: { admit() { return { peer: {} }; } },
        systemPrompt: {
          section(section) {
            sections.push(section);
            return () => {};
          }
        }
      });
    }
  };
  ctx.agents = { get: id => agents.get(id) };
  return { ctx, sections };
}

test("systemSectionForAgent prefers agent.model.current() over the creation-time options", () => {
  const agent = {
    session: { id: "s-current", header: {} },
    options: { provider: "p", model: "stale-model" },
    model: { current: () => ({ provider: "p", model: "live-model" }) }
  };
  const { ctx, sections } = fakeHost({}, new Map([["s-current", agent]]));
  apply(ctx, {
    presets: [{ id: "model-scoped", defaultEnabled: true, models: ["live-model"], systemPrompt: "LIVE MODEL SECTION" }],
    templates: []
  });
  assert.match(sections[0].text({ agent }), /LIVE MODEL SECTION/);
});

test("agentPresetOf prefers agentPresets.presetForSession() over the header snapshot", () => {
  const agent = { session: { id: "s-preset", header: { agentPreset: "old-preset" } }, options: {} };
  const registry = {
    presetForSession: session => (session === agent.session ? "new-preset" : null),
    register: async () => async () => {}
  };
  const { ctx, sections } = fakeHost({ agentPresets: registry }, new Map([["s-preset", agent]]));
  apply(ctx, {
    presets: [{ id: "preset-scoped", defaultEnabled: true, agentPresets: ["new-preset"], systemPrompt: "LIVE PRESET SECTION" }],
    templates: []
  });
  assert.match(sections[0].text({ agent }), /LIVE PRESET SECTION/);
});

test("agentPresetOf still falls back to the agentPreset projection", () => {
  const agent = { session: { id: "s-projection", header: {} }, options: {} };
  const projections = { stateOf: (_session, key) => (key === "agentPreset" ? "proj-preset" : undefined) };
  const { ctx, sections } = fakeHost({ sessionProjections: projections }, new Map([["s-projection", agent]]));
  apply(ctx, {
    presets: [{ id: "projection-scoped", defaultEnabled: true, agentPresets: ["proj-preset"], systemPrompt: "PROJECTION SECTION" }],
    templates: []
  });
  assert.match(sections[0].text({ agent }), /PROJECTION SECTION/);
});
