import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";

export const textModel = openai("gpt-4o-mini");
/** AHC agent model (Claude). Uses ANTHROPIC_API_KEY. */
export const ahcAgentModel = anthropic("claude-sonnet-5-5");
export const imageModel = openai("dall-e-3");
export const audioModel = openai("whisper-1");

export * from "ai";
export * from "./lib";
