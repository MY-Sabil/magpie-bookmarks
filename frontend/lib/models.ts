// Keep this list in sync with SUPPORTED_CHAT_MODELS in backend/app/config.py.
export type ChatModel =
  | "gemini-2.5-flash"
  | "gemini-2.5-flash-lite"
  | "gemini-2.5-pro"
  | "gemini-2.0-flash";

export const CHAT_MODELS: { id: ChatModel; label: string; blurb: string }[] = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    blurb: "Balanced speed + quality. Good default.",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    blurb: "Fastest & cheapest. Summaries get terser.",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    blurb: "Best quality. Noticeably slower and pricier.",
  },
  {
    id: "gemini-2.0-flash",
    label: "Gemini 2.0 Flash",
    blurb: "Older stable model. Use if 2.5 misbehaves.",
  },
];

export const DEFAULT_CHAT_MODEL: ChatModel = "gemini-2.5-flash";
