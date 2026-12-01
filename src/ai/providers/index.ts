import type { ChatProvider, ProviderId } from '../types';
import { anthropic } from './anthropic';
import { gemini } from './gemini';
import { openai } from './openai';
import { openrouter } from './openrouter';

export const PROVIDERS: Record<ProviderId, ChatProvider> = { anthropic, openai, gemini, openrouter };
export const PROVIDER_ORDER: ProviderId[] = ['anthropic', 'openai', 'gemini', 'openrouter'];
