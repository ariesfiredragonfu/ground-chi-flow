/**
 * GroundChiFlow → Grok bridge client.
 * Calls the Fortress Grok bridge (/ask) so the API key stays server-side.
 * Set EXPO_PUBLIC_GROK_BRIDGE_URL in .env (e.g. https://bridge.howell-forge.com).
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GrokBridgeResponse {
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  error?: string;
}

const DEFAULT_BRIDGE_URL = 'https://bridge.howell-forge.com';

function getBridgeUrl(): string {
  const url = process.env.EXPO_PUBLIC_GROK_BRIDGE_URL;
  if (url && url.startsWith('http')) return url.trim();
  return DEFAULT_BRIDGE_URL;
}

/** Bridge base URL for developer logging only. Never render this in visitor UI. */
export function getBridgeUrlForDebug(): string {
  return getBridgeUrl().replace(/\/$/, '');
}

/**
 * Visitor-facing copy for when the Coach model can't answer (bridge down, model key missing
 * or out of quota, network error). Raw server/env errors and hostnames never reach the UI.
 */
export const COACH_UNAVAILABLE_MESSAGE =
  'Coach is taking a breather right now. While it rests, try a routine: the Breathwork reset and the 6-minute meditation in the Routines tab work any time.';

export const COACH_VOICE_UNAVAILABLE_MESSAGE = "Coach's voice isn't available right now.";

export const LAB_IMPORT_UNAVAILABLE_MESSAGE =
  'Lab import uses the Coach, which is taking a breather right now. You can still add values with "Add Manual Entry".';

/** Log the raw error for developers (console only) and return safe visitor copy. */
export function toFriendlyCoachError(e: unknown, visitorMessage: string = COACH_UNAVAILABLE_MESSAGE): string {
  if (typeof console !== 'undefined') {
    console.warn('[coach] request failed:', e instanceof Error ? e.message : e);
  }
  return visitorMessage;
}

/**
 * Send messages to the Grok bridge; returns the assistant reply or throws.
 */
export async function sendToAgent(messages: ChatMessage[]): Promise<string> {
  const base = getBridgeUrl().replace(/\/$/, '');
  const endpoint = `${base}/ask`;

  const body = {
    model: 'grok-3-mini',
    messages,
    max_tokens: 1024,
    temperature: 0.7,
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data: GrokBridgeResponse = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = (data as { error?: string }).error || res.statusText;
    throw new Error(err || `Bridge returned ${res.status}`);
  }

  if (data.error) throw new Error(data.error);

  const content = data.choices?.[0]?.message?.content;
  if (content != null) return content.trim();

  throw new Error('No reply from agent');
}

/**
 * Quick reachability check for the Coach bridge (any HTTP answer counts as up; only a network
 * failure or timeout counts as down). Used to show the "resting" notice before someone types,
 * instead of after their first question fails. Sending still tries the real call either way.
 */
export async function isBridgeReachable(timeoutMs = 5000): Promise<boolean> {
  if (!isBridgeConfigured()) return false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    await fetch(`${getBridgeUrl().replace(/\/$/, '')}/health`, { method: 'GET', signal: controller?.signal });
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function isBridgeConfigured(): boolean {
  const url = getBridgeUrl();
  return !!(url && url.startsWith('http'));
}

export interface CoachTtsResponse {
  audio_base64?: string;
  content_type?: string;
  error?: string;
}

const MAX_TTS_CHARS = 4000;

/**
 * Request speech audio from bridge POST /coach/tts (ElevenLabs on server). Returns base64 MP3 or throws.
 */
export async function fetchCoachTts(text: string, voiceId: string): Promise<string> {
  const base = getBridgeUrl().replace(/\/$/, '');
  const endpoint = `${base}/coach/tts`;
  const trimmed = text.trim().slice(0, MAX_TTS_CHARS);

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: trimmed, voice_id: voiceId }),
  });

  const data: CoachTtsResponse = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = data.error || res.statusText;
    throw new Error(typeof err === 'string' ? err : `TTS failed (${res.status})`);
  }

  if (data.error) throw new Error(data.error);

  const b64 = data.audio_base64;
  if (!b64) throw new Error('No audio from bridge');

  return b64;
}
