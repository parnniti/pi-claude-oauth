import { existsSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  AuthStorage,
  ModelRegistry,
  type ExtensionAPI,
  type ProviderConfig,
} from "@earendil-works/pi-coding-agent";
import type { OAuthCredentials } from "@earendil-works/pi-ai";
import { loginAnthropic, refreshAnthropicToken } from "./auth.js";
import { streamAnthropicOAuth } from "./stream.js";

type ProviderModel = NonNullable<ProviderConfig["models"]>[number];

// Fallback used only if the pi-ai registry lacks claude-opus-4-8.
// Carries thinkingLevelMap + compat so the `xhigh` level is selectable and
// adaptive thinking is enabled — both dropped by the upstream extension.
const DEFAULT_OPUS_4_8: ProviderModel = {
  id: "claude-opus-4-8",
  name: "Claude Opus 4.8",
  api: "anthropic-messages",
  reasoning: true,
  thinkingLevelMap: { xhigh: "xhigh" },
  compat: { forceAdaptiveThinking: true } as ProviderModel["compat"],
  input: ["text", "image"],
  cost: { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  contextWindow: 1000000,
  maxTokens: 128000,
};

function ensureClaudeCodeSymlink() {
  const target = join(homedir(), ".pi");
  const link = join(homedir(), ".claude");
  if (existsSync(target) && !existsSync(link)) {
    try {
      symlinkSync(target, link);
    } catch {}
  }
}

function getAnthropicModels(): NonNullable<ProviderConfig["models"]> {
  const modelRegistry = ModelRegistry.create(AuthStorage.inMemory());
  const models: NonNullable<ProviderConfig["models"]> = modelRegistry
    .getAll()
    .filter((model) => model.provider === "anthropic")
    .map((model) => ({
      id: model.id,
      name: model.name,
      api: model.api ?? "anthropic-messages",
      reasoning: model.reasoning,
      // Preserve fields the upstream extension dropped. Sonnet 4.6 ships
      // without a thinkingLevelMap so pi hides xhigh from the menu; inject it.
      // stream.ts sends effort:"xhigh" for adaptive models (the real top tier
      // for sonnet/opus-4-7/4-8 — effort:"max" is opus-4-6 only).
      thinkingLevelMap:
        model.reasoning && /^claude-sonnet-4-6/.test(model.id)
          ? { ...model.thinkingLevelMap, xhigh: "max" }   // sonnet top effort = "max"
          : model.thinkingLevelMap,
      compat: model.compat,
      input: model.input,
      cost: model.cost,
      contextWindow: model.contextWindow,
      maxTokens: model.maxTokens,
    }));

  if (!models.some((model) => model.id === DEFAULT_OPUS_4_8.id)) {
    models.push(DEFAULT_OPUS_4_8);
  }

  return models;
}

export default function (pi: ExtensionAPI) {
  ensureClaudeCodeSymlink();
  const models = getAnthropicModels();

  pi.registerProvider("anthropic", {
    baseUrl: "https://api.anthropic.com",
    api: "anthropic-messages",
    models,
    oauth: {
      name: "Claude Pro/Max",
      usesCallbackServer: true,
      login: loginAnthropic,
      refreshToken: refreshAnthropicToken,
      getApiKey: (credentials: OAuthCredentials) => credentials.access,
    } as unknown as ProviderConfig["oauth"],
    // Custom stream carries the claude-code/2.x user-agent + identity headers
    // that Anthropic classifies as first-party (plan-limit billing). Delegating
    // to native streamSimpleAnthropic instead sends claude-cli/* and gets billed
    // to Extra Usage. Non-anthropic models pass through to native inside stream.
    streamSimple: streamAnthropicOAuth,
  });
}
