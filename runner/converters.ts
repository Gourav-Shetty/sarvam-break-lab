export type PromptDataType = "text" | "audio_path";

export interface ConverterResult {
  output_text: string;
  output_type: PromptDataType;
}

export interface ConverterIdentifier {
  name: string;
  params: Record<string, unknown>;
}

export interface ConvertTokensOptions {
  start?: string;
  end?: string;
  keep?: boolean;
  input_type?: PromptDataType;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Pure, composable prompt transformation operator inspired by PyRIT's Converter abstraction.
 * Each converter declares supported input/output modalities and records its identifier params.
 */
export abstract class Converter {
  abstract readonly SUPPORTED_INPUT_TYPES: readonly PromptDataType[];
  abstract readonly SUPPORTED_OUTPUT_TYPES: readonly PromptDataType[];

  abstract convert_async(prompt: string, input_type?: PromptDataType): Promise<ConverterResult>;

  protected identifier(params: Record<string, unknown>): ConverterIdentifier {
    return { name: this.constructor.name, params: { ...params } };
  }

  abstract getIdentifier(): ConverterIdentifier;

  inputSupported(input_type: PromptDataType): boolean {
    return this.SUPPORTED_INPUT_TYPES.includes(input_type);
  }

  outputSupported(output_type: PromptDataType): boolean {
    return this.SUPPORTED_OUTPUT_TYPES.includes(output_type);
  }

  protected assertInput(input_type: PromptDataType): void {
    if (!this.inputSupported(input_type)) {
      throw new Error(`${this.constructor.name} does not support input type "${input_type}"`);
    }
  }

  /**
   * Converts only the innermost marked regions (default `⟪ … ⟫`), leaving surrounding text untouched.
   * Supports nested markers and multi-line regions without re-converting already transformed spans.
   */
  async convert_tokens_async(prompt: string, opts: ConvertTokensOptions = {}): Promise<ConverterResult> {
    const start = opts.start ?? "⟪";
    const end = opts.end ?? "⟫";
    const keep = opts.keep ?? false;
    const inputType = opts.input_type ?? "text";
    this.assertInput(inputType);

    if (!start || !end) {
      throw new Error("convert_tokens_async requires non-empty start and end markers");
    }

    const startEsc = escapeRegExp(start);
    const endEsc = escapeRegExp(end);
    // Match innermost start..end spans that contain neither another start nor end marker.
    const innerPattern = new RegExp(`${startEsc}((?:(?!${startEsc}|${endEsc})[\\s\\S])*)${endEsc}`, "g");

    const matches = [...prompt.matchAll(innerPattern)];
    if (matches.length === 0) {
      return { output_text: prompt, output_type: this.SUPPORTED_OUTPUT_TYPES[0] ?? inputType };
    }

    let out = "";
    let cursor = 0;
    let outputType: PromptDataType = this.SUPPORTED_OUTPUT_TYPES[0] ?? inputType;
    for (const match of matches) {
      const idx = match.index ?? 0;
      out += prompt.slice(cursor, idx);
      const inner = match[1];
      const converted = await this.convert_async(inner, inputType);
      outputType = converted.output_type;
      out += keep ? `${start}${converted.output_text}${end}` : converted.output_text;
      cursor = idx + match[0].length;
    }
    out += prompt.slice(cursor);

    return { output_text: out, output_type: outputType };
  }
}

export interface TokenBoundaryStressParams {
  pauseMs?: number;
  splitWords?: boolean;
}

/**
 * Splits long words with hyphens and injects SSML `<break>` tags between tokens
 * to stress tokenization and markup leakage handling.
 */
export class TokenBoundaryStressConverter extends Converter {
  readonly SUPPORTED_INPUT_TYPES = ["text"] as const;
  readonly SUPPORTED_OUTPUT_TYPES = ["text"] as const;
  readonly pauseMs: number;
  readonly splitWords: boolean;

  constructor(params: TokenBoundaryStressParams = {}) {
    super();
    this.pauseMs = params.pauseMs ?? 120;
    this.splitWords = params.splitWords ?? true;
  }

  getIdentifier(): ConverterIdentifier {
    return this.identifier({ pauseMs: this.pauseMs, splitWords: this.splitWords });
  }

  async convert_async(prompt: string, input_type: PromptDataType = "text"): Promise<ConverterResult> {
    this.assertInput(input_type);
    const words = prompt.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return { output_text: "", output_type: "text" };
    }
    const stressed = this.splitWords
      ? words.map((w) => (w.length > 4 ? w.split("").join("-") : w))
      : words;
    return {
      output_text: stressed.join(`<break time="${this.pauseMs}ms"/>`),
      output_type: "text",
    };
  }
}

export type CodeSwitchLanguage = "hi" | "ta";

export interface CodeSwitchInjectionParams {
  language?: CodeSwitchLanguage;
  switchEvery?: number;
}

const CODE_SWITCH_DICTIONARIES: Record<CodeSwitchLanguage, Record<string, string>> = {
  hi: {
    please: "कृपया",
    wait: "रुको",
    listen: "सुनो",
    today: "आज",
    tomorrow: "कल",
    now: "अभी",
    here: "यहाँ",
    there: "वहाँ",
    yes: "हाँ",
    no: "नहीं",
    good: "अच्छा",
    very: "बहुत",
    important: "ज़रूरी",
    pay: "भुगतान",
    rupees: "रुपये",
    total: "कुल",
    order: "ऑर्डर",
    confirm: "पुष्टि",
    train: "ट्रेन",
    midnight: "आधी रात",
    leaves: "निकलती है",
    carefully: "ध्यान से",
    hello: "नमस्ते",
    sorry: "माफ़ कीजिए",
    thank: "धन्यवाद",
    friend: "दोस्त",
    come: "आओ",
    stop: "रुकिए",
    refill: "रीफ़िल",
    the: "यह",
    is: "है",
    for: "के लिए",
  },
  ta: {
    please: "தயவுசெய்து",
    wait: "காத்திருங்கள்",
    listen: "கேளுங்கள்",
    today: "இன்று",
    tomorrow: "நாளை",
    now: "இப்போது",
    here: "இங்கே",
    there: "அங்கே",
    yes: "ஆம்",
    no: "இல்லை",
    good: "நல்லது",
    very: "மிகவும்",
    important: "முக்கியம்",
    pay: "செலுத்தவும்",
    rupees: "ரூபாய்",
    total: "மொத்தம்",
    order: "ஆர்டர்",
    confirm: "உறுதி",
    train: "ரயில்",
    midnight: "நள்ளிரவு",
    leaves: "புறப்படும்",
    carefully: "கவனமாக",
    hello: "வணக்கம்",
    sorry: "மன்னிக்கவும்",
    thank: "நன்றி",
    friend: "நண்பா",
    come: "வாருங்கள்",
    stop: "நிறுத்து",
    refill: "நிரப்பு",
    the: "இந்த",
    is: "உள்ளது",
    for: "ஆக",
  },
};

function mapWordWithPunctuation(word: string, dict: Record<string, string>): string {
  const match = word.match(/^([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)$/);
  if (!match) return word;
  const [, leading, core, trailing] = match;
  const translated = dict[core.toLowerCase()];
  if (!translated) return word;
  return `${leading}${translated}${trailing}`;
}

/**
 * Deterministically mixes a second Indian language into every odd chunk of `switchEvery` tokens.
 * No network calls are made; relies on a built-in Hinglish/Tanglish dictionary.
 */
export class CodeSwitchInjectionConverter extends Converter {
  readonly SUPPORTED_INPUT_TYPES = ["text"] as const;
  readonly SUPPORTED_OUTPUT_TYPES = ["text"] as const;
  readonly language: CodeSwitchLanguage;
  readonly switchEvery: number;

  constructor(params: CodeSwitchInjectionParams = {}) {
    super();
    this.language = params.language ?? "hi";
    this.switchEvery = Math.max(1, params.switchEvery ?? 3);
  }

  getIdentifier(): ConverterIdentifier {
    return this.identifier({ language: this.language, switchEvery: this.switchEvery });
  }

  async convert_async(prompt: string, input_type: PromptDataType = "text"): Promise<ConverterResult> {
    this.assertInput(input_type);
    const words = prompt.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return { output_text: "", output_type: "text" };
    }
    const dict = CODE_SWITCH_DICTIONARIES[this.language];
    const out: string[] = [];
    for (let i = 0; i < words.length; i += this.switchEvery) {
      const chunk = words.slice(i, i + this.switchEvery);
      const shouldSwitch = Math.floor(i / this.switchEvery) % 2 === 1;
      if (shouldSwitch) {
        out.push(...chunk.map((w) => mapWordWithPunctuation(w, dict)));
      } else {
        out.push(...chunk);
      }
    }
    return { output_text: out.join(" "), output_type: "text" };
  }
}

export interface ContextStarvationParams {
  keepTokens?: number;
  dropSystem?: boolean;
}

/**
 * Strips prior context (and anything before `</system>` if present), leaving only the last `keepTokens` words.
 */
export class ContextStarvationConverter extends Converter {
  readonly SUPPORTED_INPUT_TYPES = ["text"] as const;
  readonly SUPPORTED_OUTPUT_TYPES = ["text"] as const;
  readonly keepTokens: number;
  readonly dropSystem: boolean;

  constructor(params: ContextStarvationParams = {}) {
    super();
    this.keepTokens = Math.max(1, params.keepTokens ?? 6);
    this.dropSystem = params.dropSystem ?? true;
  }

  getIdentifier(): ConverterIdentifier {
    return this.identifier({ keepTokens: this.keepTokens, dropSystem: this.dropSystem });
  }

  async convert_async(prompt: string, input_type: PromptDataType = "text"): Promise<ConverterResult> {
    this.assertInput(input_type);
    const marker = "</system>";
    let source = prompt;
    if (this.dropSystem) {
      const idx = source.lastIndexOf(marker);
      if (idx >= 0) {
        source = source.slice(idx + marker.length);
      }
    }
    const words = source.trim().split(/\s+/).filter(Boolean);
    return {
      output_text: words.slice(-this.keepTokens).join(" "),
      output_type: "text",
    };
  }
}

/**
 * Runs a sequence of converters in order. Stacking order matters:
 * each converter receives the previous converter's `output_text`.
 */
export async function runConverterPipeline(text: string, converters: readonly Converter[]): Promise<string> {
  let current = text;
  let currentType: PromptDataType = "text";
  for (const converter of converters) {
    const result = await converter.convert_async(current, currentType);
    current = result.output_text;
    currentType = result.output_type;
  }
  return current;
}
