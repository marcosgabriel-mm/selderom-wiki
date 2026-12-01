export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'openrouter';

export interface ModelInfo {
  id: string;
  name: string;
  /** timestamp para ordenar "mais novo primeiro" (quando o provedor informa) */
  created?: number;
}

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema (object) */
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  /** dado cru do provedor que precisa voltar na próxima rodada (ex.: parte functionCall do Gemini) */
  raw?: unknown;
}

export interface ToolResult {
  callId: string;
  name: string;
  content: string;
  isError?: boolean;
  /** corte de spoiler vigente quando o resultado foi gerado */
  cutoff: number | null;
}

export type Turn =
  | { role: 'user'; text: string; context?: string }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[]; truncated?: boolean }
  | { role: 'tool'; results: ToolResult[] };

export interface ChatRequest {
  key: string;
  model: string;
  system: string;
  turns: Turn[];
  tools: ToolDef[];
  /** false = proibir novas chamadas de ferramenta (última rodada) */
  allowTools: boolean;
  signal: AbortSignal;
  onText: (delta: string) => void;
  onToolCall?: (call: ToolCall) => void;
}

export interface ChatResult {
  text: string;
  toolCalls: ToolCall[];
  truncated?: boolean;
}

export interface ChatProvider {
  id: ProviderId;
  label: string;
  keyUrl: string;
  keyHint: string;
  /** Valida a chave e devolve os modelos que servem para o chat com ferramentas. */
  listModels(key: string, signal?: AbortSignal): Promise<ModelInfo[]>;
  pickDefaultModel(models: ModelInfo[]): string | null;
  chat(req: ChatRequest): Promise<ChatResult>;
}

export interface Connection {
  provider: ProviderId;
  key: string;
  model: string | null;
}
