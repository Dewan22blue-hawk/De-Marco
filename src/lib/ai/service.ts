import { createClient } from "@/lib/supabase/server";
import { GeminiProvider, GEMINI_MODEL } from "./gemini-provider";
import { AITaskType, AIContext, AIDesignRequest } from "./types";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";
import { DesignOutputSchema, DesignOutput } from "@/schemas/ai-content";
import {
  brandRebrandOutputSchema,
  type BrandRebrandOutput,
} from "@/schemas/brand";
import {
  BUILTIN_BRAND_BACKGROUNDS,
  SUPPORTED_BRAND_FONTS,
} from "@/lib/brand/backgrounds";
import {
  videoOutlineOutputSchema,
  videoSceneSchema,
  type AnimationStyleId,
  type VideoOutlineOutput,
  type VideoScene,
} from "@/schemas/motion-video";
import { getOrgApiKey } from "./key-vault";
import { hasPermission } from "@/lib/auth/authorization";

function sanitizeErrorMessage(error: unknown): string {
  if (!error) return "Unknown error";
  const rawMsg = error instanceof Error ? error.message : String(error);
  return rawMsg
    .replace(/([?&]key=)[^&\s"'>]+/gi, '$1[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .slice(0, 500);
}

export async function runAITask<T = any>(opts: {
  organization_id: string;
  task_type: AITaskType;
  prompt: string;
  system_prompt?: string;
  context?: AIContext;
  brand?: any;
  schema?: z.ZodSchema<T>;
}): Promise<T> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Fetch Brand Kit if not provided in context
  let brand = opts.context?.brand || opts.brand;
  if (!brand) {
    const { data: fetchedBrand } = await supabase
      .from("brands")
      .select("*")
      .eq("organization_id", opts.organization_id)
      .eq("is_default", true)
      .maybeSingle();
    
    if (fetchedBrand) {
      brand = fetchedBrand;
    }
  }

  let systemPrompt = opts.system_prompt
    ? opts.system_prompt
    : "You are an expert marketing copywriter and strategist.\n";

  if (!opts.system_prompt && brand) {
    systemPrompt += `
Brand Context:
Name: ${brand.name}
Tagline: ${brand.tagline || 'N/A'}
Description: ${brand.description || 'N/A'}
Tone: ${brand.tone_of_voice?.join(', ') || 'Professional'}
Forbidden words: ${brand.forbidden_words?.join(', ') || 'None'}
Preferred CTA: ${brand.preferred_cta || 'N/A'}
`;
  }

  systemPrompt += `
Strict Constraints & Anti-Hallucination Rules:
- DO NOT invent or hallucinate any prices, discounts, promotions, or factual claims unless explicitly provided in the context.
- Adhere strictly to the Brand Context and tone of voice.
`;

  if (opts.schema) {
    systemPrompt += `\nYou must return ONLY a valid JSON object matching the requested schema. Do not include markdown formatting, backticks, or any conversational text.`;
  }

  const startedAt = Date.now();
  let response: any = null;
  let finalOutput: any = null;
  let runStatus: 'success' | 'error' = 'success';
  let runErrorMessage: string | null = null;
  let executionError: unknown = null;

  try {
    const apiKey = await getOrgApiKey(opts.organization_id, 'gemini');
    if (!apiKey) throw new Error("AI provider configuration missing");

    const provider = new GeminiProvider(apiKey);

    response = await provider.generateText({
      prompt: opts.prompt,
      systemPrompt,
      temperature: 0.7,
      jsonMode: !!opts.schema,
    });

    const text = response.text;
    finalOutput = text;

    if (opts.schema) {
      const rawText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        console.error("[AI] JSON.parse failed. Raw text:", rawText);
        throw new Error(`Invalid AI output format - not valid JSON: ${rawText.slice(0, 200)}`);
      }
      const validated = opts.schema.safeParse(parsed);
      if (!validated.success) {
        console.error("[AI] Schema validation failed:", JSON.stringify(validated.error.issues, null, 2));
        console.error("[AI] Parsed object:", JSON.stringify(parsed, null, 2));
        throw new Error(`Invalid AI output format - schema validation failed: ${validated.error.issues.map(i => i.message).join(", ")}`);
      }
      finalOutput = validated.data;
    }
  } catch (err) {
    runStatus = 'error';
    runErrorMessage = sanitizeErrorMessage(err);
    executionError = err;
  }

  const durationMs = Date.now() - startedAt;

  // Log to ai_runs (always exactly one row)
  const promptTokens = response?.usage?.promptTokens ?? 0;
  const completionTokens = response?.usage?.completionTokens ?? 0;
  const totalTokens = response?.usage?.totalTokens ?? 0;

  const { data: run, error: runError } = await supabase
    .from("ai_runs")
    .insert({
      organization_id: opts.organization_id,
      task_type: opts.task_type,
      input_context: { prompt: opts.prompt, context: opts.context },
      output: runStatus === 'success' ? finalOutput : null,
      created_by: user.id,
      status: runStatus,
      error_message: runErrorMessage,
      provider: 'gemini',
      model: GEMINI_MODEL,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: totalTokens,
      duration_ms: durationMs,
    })
    .select()
    .single();

  if (runError) {
    console.error("Failed to log AI run:", runError);
  } else if (run && runStatus === 'success') {
    // Create Audit Log for AI execution
    await createAuditLog({
      organization_id: opts.organization_id,
      table_name: "ai_runs",
      record_id: run.id,
      action: "create",
      new_data: { task_type: opts.task_type }
    });
  }

  if (executionError) {
    throw executionError;
  }

  return finalOutput as T;
}

export async function resolveTemplateVariablesWithAI(opts: {
  organization_id: string;
  template: any;
  brandKit?: any;
  assets?: any[];
  context?: string;
}) {


  const variables = opts.template.template_variables || [];
  if (variables.length === 0) return {};

  let systemPrompt = "You are an expert marketing copywriter and design strategist.\n";
  systemPrompt += "Your task is to map values to template variables based on the user's brief.\n";
  
  if (opts.brandKit) {
    systemPrompt += `
Brand Guidelines:
- Name: ${opts.brandKit.name}
- Tagline: ${opts.brandKit.tagline || 'N/A'}
- Tone of Voice: ${opts.brandKit.tone_of_voice?.join(', ') || 'Professional'}
- Forbidden Words: ${opts.brandKit.forbidden_words?.join(', ') || 'None'}
`;
  }

  if (opts.assets && opts.assets.length > 0) {
    systemPrompt += "\nAvailable Asset IDs (for image variables):\n";
    opts.assets.forEach(a => {
      systemPrompt += `- ${a.id} (Tags: ${a.tags?.join(', ') || 'none'}, Desc: ${a.description || 'none'})\n`;
    });
  }

  systemPrompt += `
Template Variables:
${JSON.stringify(variables.map((v: any) => ({
  id: v.id,
  name: v.name,
  type: v.variable_type,
  placeholder: v.placeholder
})), null, 2)}

`;

  try {
    return await runAITask<Record<string, string>>({
      organization_id: opts.organization_id,
      task_type: "design_suggestion",
      prompt: opts.context || "Generate suitable content for these variables.",
      system_prompt: systemPrompt,
      context: { template: opts.template, assets: opts.assets },
      brand: opts.brandKit,
      schema: z.record(z.string(), z.string()),
    });
  } catch (e) {
    console.error("Failed to resolve template variables with AI:", e);
    return {};
  }
}

export async function generateHybridDesign(opts: {
  organization_id: string;
  request: AIDesignRequest;
}): Promise<DesignOutput> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const isAllowed = await hasPermission("designs.create");
  if (!isAllowed) throw new Error("Forbidden: Missing designs.create permission");

  let assets = opts.request.assets;
  if (!assets) {
    const { data: fetchedAssets } = await supabase
      .from("assets")
      .select("id, name, asset_type, tags, description")
      .eq("organization_id", opts.organization_id)
      .is("deleted_at", null)
      .limit(50);
    assets = fetchedAssets || [];
  }

  let template = null;
  if (opts.request.templateId) {
    const { data: fetchedTemplate } = await supabase
      .from("templates")
      .select("*")
      .eq("id", opts.request.templateId)
      .single();
    template = fetchedTemplate;
  }

  let campaign = null;
  if (opts.request.campaignId) {
    const { data: fetchedCampaign } = await supabase
      .from("campaigns")
      .select("id, name, code, objective, target_audience, description")
      .eq("id", opts.request.campaignId)
      .eq("organization_id", opts.organization_id)
      .is("deleted_at", null)
      .maybeSingle();
    campaign = fetchedCampaign;
  }

  const fullPrompt = opts.request.prompt;
  let taskInstruction = "";

  if (template) {
    taskInstruction = `You are an expert graphic designer and template engine. Fill these template variables and adjust the layout based on the user's brief.
Template Name: ${template.name}
Template Dimensions: ${template.width}x${template.height} ${template.unit}
Template Elements: ${JSON.stringify(template.elements)}
Template Variables: ${JSON.stringify(template.template_variables)}
Instructions: Return a complete updated DesignOutput matching the requested schema. Map the user's content and assets to the appropriate template variables, preserving IDs where applicable.`;
  } else {
    taskInstruction = `You are an expert graphic designer. Create a complete, beautiful design layout from scratch based on the user brief.
Requested Dimensions: ${opts.request.dimension?.width || 1080}x${opts.request.dimension?.height || 1080} px.
Instructions: Return a complete DesignOutput matching the requested schema with all elements appropriately positioned, sized, and styled.`;
  }

  if (campaign) {
    taskInstruction += `\n\nCampaign Context:`;
    if (campaign.name) taskInstruction += `\n- Campaign Name: ${campaign.name}`;
    if (campaign.code) taskInstruction += `\n- Campaign Code: ${campaign.code}`;
    if (campaign.objective) taskInstruction += `\n- Objective: ${campaign.objective}`;
    if (campaign.target_audience) taskInstruction += `\n- Target Audience: ${campaign.target_audience}`;
    if (campaign.description) taskInstruction += `\n- Description: ${campaign.description}`;
  }

  if (assets && assets.length > 0) {
    taskInstruction += `\n\nAvailable Asset IDs for image/logo usage:\n`;
    taskInstruction += assets.map((a: any) => `- ${a.id} (${a.asset_type}): ${a.name} [Tags: ${a.tags?.join(', ') || 'N/A'}]`).join('\n');
  }

  const w = opts.request.dimension?.width || 1080;
  const h = opts.request.dimension?.height || 1080;
  const schemaHint = `\n\nReturn ONLY a valid JSON object (no markdown, no explanation) with this structure:\n{"name":"<title>","design_type":"flyer|poster|banner|social_post|social_story|custom","width":${w},"height":${h},"unit":"px","elements":[{"id":"el_1","type":"text|image|logo|shape","content":"<text>","x":0,"y":0,"width":200,"height":50,"style":{}}]}`;
  const promptToSend = `${taskInstruction}\n\nUser Brief: ${fullPrompt}${schemaHint}`;

  return runAITask<DesignOutput>({
    organization_id: opts.organization_id,
    task_type: "design_suggestion",
    prompt: promptToSend,
    context: {
      assets,
      template,
      brand: opts.request.brandContext,
      campaign: campaign || undefined,
    },
    schema: DesignOutputSchema,
  });
}

export async function generateVideoOutlineWithAI(opts: {
  organization_id: string;
  topic: string;
  sceneCount: number;
  animationStyle: AnimationStyleId;
  aspectRatio: string;
  brandKit?: any;
}): Promise<VideoOutlineOutput> {
  const isAllowed = await hasPermission("videos.create");
  if (!isAllowed) throw new Error("Forbidden: Missing videos.create permission");

  const safeCount = Math.max(2, Math.min(12, Math.round(opts.sceneCount)));
  const prompt = `Buatkan storyboard outline video motion graphics tepat ${safeCount} scene untuk format ${opts.aspectRatio} dengan gaya visual "${opts.animationStyle}".

Topik / Brief:
${opts.topic}

Aturan wajib:
1. DILARANG menulis label struktur seperti "Hook:", "Intro:", "Opening:", "Kesimpulan:", "CTA:", atau "Scene 1:" di dalam title maupun subtitle.
2. Gunakan Bahasa Indonesia yang natural dan profesional sesuai Brand Context.
3. Setiap scene wajib memiliki:
   - title (maks 45 karakter)
   - discussion (arahan visual/poin; gunakan "A -> B -> C" jika visualType="remotion" & remotionKind="diagram", atau angka metrik jika "chart")
   - subtitle (1 kalimat narasi spoken-style 8-15 kata)
   - duration (4 sampai 8 detik)
   - visualType ("remotion" atau "image")
   - remotionKind ("diagram" | "chart" | "code" | "typography") jika visualType="remotion"
   - imageFormat ("illustration" | "png-cutout") jika visualType="image"
   - imagePrompt (Bahasa Inggris, tanpa teks di dalam gambar) jika visualType="image"

Kembalikan HANYA objek JSON valid dengan format:
{"videoTitle":"...","scenes":[{"title":"...","discussion":"...","subtitle":"...","duration":5,"visualType":"remotion","remotionKind":"typography"}]}`;

  return runAITask<VideoOutlineOutput>({
    organization_id: opts.organization_id,
    task_type: "video_outline_generation",
    prompt,
    brand: opts.brandKit,
    context: { userGoal: opts.topic, brand: opts.brandKit },
    schema: videoOutlineOutputSchema,
  });
}

export async function generateVideoSceneWithAI(opts: {
  organization_id: string;
  videoTitle: string;
  sceneId: string;
  sceneIndex: number;
  totalScenes: number;
  sceneTitle: string;
  discussion: string;
  durationSec: number;
  width: number;
  height: number;
  background: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  animationStyle: AnimationStyleId;
  brandKit?: any;
}): Promise<VideoScene> {
  const isAllowed = await hasPermission("videos.update");
  const canCreate = isAllowed || (await hasPermission("videos.create"));
  if (!canCreate) throw new Error("Forbidden: Missing videos permission");

  const cx = Math.round(opts.width / 2);
  const safeMaxY = opts.height > opts.width ? opts.height - 460 : opts.height - 220;

  const prompt = `Buatkan 1 scene JSON Remotion untuk video "${opts.videoTitle}" (Scene ${opts.sceneIndex + 1} dari ${opts.totalScenes}).
ID scene WAJIB: "${opts.sceneId}"
Judul scene: ${opts.sceneTitle}
Pembahasan / Arahan: ${opts.discussion}
Durasi: ${opts.durationSec} detik
Kanvas: ${opts.width}x${opts.height} px (tengah horizontal x=${cx}, posisi aman Y antara 220 sampai ${safeMaxY})
Tema: background ${opts.background}, primary ${opts.primaryColor}, accent ${opts.accentColor}, text ${opts.textColor}
Gaya animasi: ${opts.animationStyle}

Tipe layer yang diperbolehkan (pilih 2-5 layer visual yang rapi & seimbang):
- text: { id, type:"text", text, position:{x,y}, style:{fontSize,fontWeight,color,align,maxWidth}, animation:{in,duration,delay} }
- shape: { id, type:"shape", shape:"circle|rectangle|line|arrow|polygon", position:{x,y}, size:{width,height}, style:{fill,stroke,strokeWidth,borderRadius}, animation:{in,duration,delay} }
- image (khusus built-in icon): { id, type:"image", mediaType:"icon", iconName:"cpu|brain|sparkles|code|database|network|check|zap|layers|arrow-right", position:{x,y}, size:{width,height}, style:{color}, animation:{in,duration,delay} }
- diagram: { id, type:"diagram", variant:"flowchart|process|node|tree|architecture|sequence", position:{x,y}, size:{width,height}, nodes:[{id,label,sublabel?,highlight?}], animation:{in,duration,delay} }
- chart: { id, type:"chart", variant:"bar|pie|line|counter|progress", title?, position:{x,y}, size:{width,height}, data:[{label,value,suffix?}], animation:{in,duration,delay} }
- code: { id, type:"code", variant:"editor|terminal", code, language?, filename?, typing?:true, position:{x,y}, size:{width,height}, animation:{in,duration,delay} }

DILARANG menggunakan URL eksternal atau mediaType:"image" tanpa referensi aset Deraly.
Semua ID layer wajib unik. Kembalikan HANYA objek JSON scene valid.`;

  return runAITask<VideoScene>({
    organization_id: opts.organization_id,
    task_type: "video_scene_generation",
    prompt,
    brand: opts.brandKit,
    context: { userGoal: opts.discussion, brand: opts.brandKit },
    schema: videoSceneSchema,
  });
}

export async function generateBrandRebrandWithAI(opts: {
  organization_id: string;
  brief: string;
}): Promise<BrandRebrandOutput> {
  const prompt = `Buatkan identitas Brand Kit profesional dan modern dalam Bahasa Indonesia berdasarkan brief berikut:

${opts.brief}

Aturan wajib:
1. primary_color, secondary_color, dan accent_color wajib HEX 6 digit (#RRGGBB) dengan kontras keterbacaan tinggi.
2. heading_font dan body_font wajib dipilih dari daftar ini: ${SUPPORTED_BRAND_FONTS.slice(0, 10).join(", ")}.
3. default_background_id pilih salah satu dari: ${BUILTIN_BRAND_BACKGROUNDS.map((b) => b.id).join(", ")}.
4. short_name maksimal 10 karakter huruf/angka singkat.
5. Jangan mengarang klaim harga atau promosi palsu.

Kembalikan HANYA objek JSON valid sesuai skema yang diminta.`;

  return runAITask<BrandRebrandOutput>({
    organization_id: opts.organization_id,
    task_type: "brand_rebranding",
    prompt,
    system_prompt:
      "You are a Senior Brand Strategist and Visual Identity Architect. Design cohesive, accessible brand palettes and editorial identities.",
    context: { userGoal: opts.brief },
    schema: brandRebrandOutputSchema,
  });
}

