
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { SIKH_SYSTEM_INSTRUCTION, MODELS } from "../constants";

const getApiKey = () => {
  return process.env.API_KEY || '';
};

export const getStreamingResponse = async function* (
  prompt: string, 
  isThinking: boolean = false,
  useSearch: boolean = false
) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key is missing.");
  
  const ai = new GoogleGenAI({ apiKey });
  
  const config: any = {
    systemInstruction: SIKH_SYSTEM_INSTRUCTION,
    temperature: isThinking ? 0.7 : 0.2,
  };

  if (useSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  if (isThinking) {
    // Reserve tokens for output to prevent empty responses during long thinking tasks
    config.maxOutputTokens = 30000;
    config.thinkingConfig = { thinkingBudget: 24576 };
  } else {
    config.thinkingConfig = { thinkingBudget: 0 };
  }

  const modelToUse = isThinking ? MODELS.THINKING : MODELS.FAST;

  try {
    const responseStream = await ai.models.generateContentStream({
      model: modelToUse,
      contents: prompt, // Simplified to string for better performance
      config,
    });

    for await (const chunk of responseStream) {
      const text = chunk.text || "";
      const grounding = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const urls = grounding?.map((c: any) => c.web).filter(Boolean) || [];
      
      if (text || urls.length > 0) {
        yield { text, urls };
      }
    }
  } catch (error) {
    console.error("Gemini Stream Error:", error);
    throw error;
  }
};

export const analyzeImage = async (prompt: string, base64Image: string, mimeType: string): Promise<string> => {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });
  const imagePart = {
    inlineData: {
      mimeType: mimeType,
      data: base64Image,
    },
  };
  const textPart = { text: prompt };
  
  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: MODELS.IMAGE,
      contents: { parts: [imagePart, textPart] },
      config: {
        systemInstruction: SIKH_SYSTEM_INSTRUCTION,
        temperature: 0.4,
      },
    });
    return response.text || "I was unable to derive spiritual insight from this image. 🧡";
  } catch (error) {
    console.error("Image Analysis Error:", error);
    return "The reflection was interrupted. Please try again. ☬";
  }
};

export function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
