import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { question?: unknown; context?: unknown } | null;
  if (typeof body?.question !== "string" || !body.question.trim() || body.question.length > 800) return NextResponse.json({ error: "Ask a concise question about the slate." }, { status: 400 });
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "Analyst chat needs GEMINI_API_KEY configured in this Vercel project. It will not fabricate an answer without a live model." }, { status: 503 });
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL || "gemini-2.5-flash")}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ system_instruction: { parts: [{ text: "You are Point Taken's evidence-led sports research analyst. You do not guarantee results, call anything a lock, recommend stake sizes, or invent injuries, odds, or sources. Answer using only provided game context. State what cannot be concluded and suggest what evidence would change the read. Be concise and human." }] }, contents: [{ role: "user", parts: [{ text: `Question: ${body.question}\n\nCurrent slate context: ${typeof body.context === "string" ? body.context.slice(0, 7000) : "No live context supplied."}` }] }], generationConfig: { maxOutputTokens: 500, responseMimeType: "text/plain" } }), signal: AbortSignal.timeout(24_000),
    });
    const data = await response.json() as GeminiResponse;
    const answer = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
    if (!response.ok || !answer) throw new Error(data.error?.message || "No answer returned");
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ error: "The analyst is unavailable right now. Check the data and try again." }, { status: 502 });
  }
}
