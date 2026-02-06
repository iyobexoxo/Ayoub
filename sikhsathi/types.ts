
export enum AppMode {
  DIALOGUE = 'DIALOGUE',
  VOICE_LIVE = 'VOICE_LIVE',
  IMAGE_ANALYSIS = 'IMAGE_ANALYSIS'
}

export interface Message {
  role: 'user' | 'model';
  text: string;
  isThinking?: boolean;
  groundingUrls?: Array<{ title: string; uri: string }>;
}

export interface TranscriptionItem {
  type: 'user' | 'model';
  text: string;
}
