import { NextRequest, NextResponse } from 'next/server';

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL ?? 'http://192.168.1.234:11434';
const SCAN_MODEL = process.env.SCAN_MODEL ?? 'llava:7b';
const SCAN_TIMEOUT_MS = 30_000;

const PROMPT = `You are reading an appliance label or nameplate in a photograph.
Extract the following fields and respond ONLY with a JSON object — no markdown, no explanation, no other text.

Fields:
- brand: manufacturer name (e.g. "LG", "Samsung", "Whirlpool"). Use null if not visible.
- model: model number (e.g. "WM3500CW"). Use null if not visible.
- serial: serial number. Use null if not visible.
- ageRange: estimate the appliance age from any visible date codes or manufacture year. Use exactly one of "<5", "5-10", or "10+". Use null if unknown.

Example: {"brand":"Whirlpool","model":"WRF535SWHZ","serial":"HR4517423","ageRange":"5-10"}`;

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart data' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'Missing file field' }, { status: 400 });
  }

  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'File must be an image' }, { status: 415 });
  }

  const bytes = await file.arrayBuffer();
  const b64 = Buffer.from(bytes).toString('base64');
  const dataUrl = `data:${file.type || 'image/jpeg'};base64,${b64}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);

  let raw: string;
  try {
    const res = await fetch(`${OLLAMA_BASE_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: SCAN_MODEL,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: dataUrl } },
              { type: 'text', text: PROMPT },
            ],
          },
        ],
        stream: false,
      }),
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const err = await res.text();
      console.error('[appliance-scan] Ollama error:', res.status, err);
      return NextResponse.json({ error: 'Scan service unavailable' }, { status: 503 });
    }

    const data = await res.json();
    raw = data.choices?.[0]?.message?.content ?? '';
  } catch (err) {
    clearTimeout(timeout);
    console.error('[appliance-scan] Request failed:', err);
    return NextResponse.json({ error: 'Scan service unavailable' }, { status: 503 });
  }

  // Extract JSON — model may wrap it in ```json ... ``` code fences
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error('[appliance-scan] No JSON in response:', raw);
    return NextResponse.json({ error: 'Could not parse scan result' }, { status: 422 });
  }

  let parsed: { brand?: string | null; model?: string | null; serial?: string | null; ageRange?: string | null };
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    console.error('[appliance-scan] JSON parse failed:', jsonMatch[0]);
    return NextResponse.json({ error: 'Could not parse scan result' }, { status: 422 });
  }

  const VALID_AGE_RANGES = new Set(['<5', '5-10', '10+']);

  return NextResponse.json({
    brand: parsed.brand ?? null,
    model: parsed.model ?? null,
    serial: parsed.serial ?? null,
    ageRange: VALID_AGE_RANGES.has(parsed.ageRange ?? '') ? parsed.ageRange : null,
  });
}
