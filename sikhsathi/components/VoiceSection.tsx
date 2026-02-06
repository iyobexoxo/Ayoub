
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { SIKH_SYSTEM_INSTRUCTION, MODELS } from '../constants';
import { encode, decode, decodeAudioData } from '../services/geminiService';
import { TranscriptionItem } from '../types';

interface VoiceSectionProps {
  onAskAboutText: (text: string) => void;
}

const VoiceSection: React.FC<VoiceSectionProps> = ({ onAskAboutText }) => {
  const [isActive, setIsActive] = useState(false);
  const [transcriptions, setTranscriptions] = useState<TranscriptionItem[]>([]);
  const [partialTranscript, setPartialTranscript] = useState<{ user: string; model: string }>({ user: '', model: '' });
  const [error, setError] = useState<string | null>(null);
  const [selectionBox, setSelectionBox] = useState<{ x: number, y: number, text: string } | null>(null);
  const [volume, setVolume] = useState(0);

  const audioContextRef = useRef<{ input: AudioContext; output: AudioContext } | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);
  const transcriptRef = useRef({ user: '', model: '' });

  // REFINED NOISE GATE: Lower threshold for better sensitivity in noisy environments
  const NOISE_THRESHOLD = 0.008; 

  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectionBox(null);
      return;
    }

    const text = selection.toString().trim();
    if (!text) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    
    let node: HTMLElement | null = selection.anchorNode as HTMLElement;
    let isModelContent = false;
    while (node && node !== document.body) {
      if (node.getAttribute?.('data-role') === 'model') {
        isModelContent = true;
        break;
      }
      node = node.parentElement;
    }

    if (isModelContent) {
      setSelectionBox({
        x: rect.left + rect.width / 2,
        y: rect.top + window.scrollY - 45,
        text: text
      });
    } else {
      setSelectionBox(null);
    }
  };

  const applyContext = (e: React.MouseEvent) => {
    e.preventDefault();
    if (selectionBox) {
      onAskAboutText(selectionBox.text);
      setSelectionBox(null);
      window.getSelection()?.removeAllRanges();
    }
  };

  const stopSession = useCallback(() => {
    if (sessionRef.current) {
      try { sessionRef.current.close?.(); } catch (e) {}
      sessionRef.current = null;
    }
    setIsActive(false);
    setVolume(0);
    for (const source of sourcesRef.current.values()) {
      try { source.stop(); } catch(e) {}
    }
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setPartialTranscript({ user: '', model: '' });
  }, []);

  const startSession = async () => {
    try {
      setError(null);
      const apiKey = process.env.API_KEY;
      if (!apiKey) throw new Error("API Key is missing.");
      
      const ai = new GoogleGenAI({ apiKey });
      
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      await inputCtx.resume();
      await outputCtx.resume();
      
      audioContextRef.current = { input: inputCtx, output: outputCtx };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: MODELS.VOICE,
        callbacks: {
          onopen: () => {
            setIsActive(true);
            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              
              let sum = 0;
              for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              setVolume(rms);

              if (rms > NOISE_THRESHOLD) {
                const int16 = new Int16Array(inputData.length);
                for (let i = 0; i < inputData.length; i++) {
                  const s = Math.max(-1, Math.min(1, inputData[i]));
                  int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                sessionPromise.then(s => s.sendRealtimeInput({ 
                  media: { 
                    data: encode(new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength)), 
                    mimeType: 'audio/pcm;rate=16000' 
                  } 
                })).catch(err => console.error("Realtime input failed", err));
              }
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (m: LiveServerMessage) => {
            if (m.serverContent?.interrupted) {
              for (const source of sourcesRef.current.values()) {
                try { source.stop(); } catch(e) {}
              }
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setPartialTranscript(prev => ({ ...prev, model: '' }));
            }

            if (m.serverContent?.outputTranscription) {
              const text = m.serverContent.outputTranscription.text;
              transcriptRef.current.model += text;
              setPartialTranscript(prev => ({ ...prev, model: transcriptRef.current.model }));
            } else if (m.serverContent?.inputTranscription) {
              const text = m.serverContent.inputTranscription.text;
              transcriptRef.current.user += text;
              setPartialTranscript(prev => ({ ...prev, user: transcriptRef.current.user }));
            }
            
            if (m.serverContent?.turnComplete) {
              setTranscriptions(p => {
                const updates = [...p];
                if (transcriptRef.current.user) updates.push({ type: 'user', text: transcriptRef.current.user });
                if (transcriptRef.current.model) updates.push({ type: 'model', text: transcriptRef.current.model });
                return updates;
              });
              transcriptRef.current = { user: '', model: '' };
              setPartialTranscript({ user: '', model: '' });
            }
            
            const audioData = m.serverContent?.modelTurn?.parts?.find(p => p.inlineData)?.inlineData?.data;
            
            if (audioData) {
              const out = audioContextRef.current?.output;
              if (out) {
                if (out.state === 'suspended') await out.resume();
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, out.currentTime);
                const buffer = await decodeAudioData(decode(audioData), out, 24000, 1);
                const s = out.createBufferSource();
                s.buffer = buffer;
                s.connect(out.destination);
                s.addEventListener('ended', () => sourcesRef.current.delete(s));
                s.start(nextStartTimeRef.current);
                nextStartTimeRef.current += buffer.duration;
                sourcesRef.current.add(s);
              }
            }
          },
          onerror: (e) => {
            console.error("Live Session Error:", e);
            setError("Connection issue detected. Please check your microphone and speak clearly. 🧡");
            setIsActive(false);
          },
          onclose: () => setIsActive(false),
        },
        config: {
          responseModalities: [Modality.AUDIO],
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          speechConfig: { 
            voiceConfig: { 
              prebuiltVoiceConfig: { voiceName: 'Charon' } 
            } 
          },
          systemInstruction: SIKH_SYSTEM_INSTRUCTION.trim(),
        },
      });
      sessionRef.current = await sessionPromise;
    } catch (err: any) {
      setError(err.message || "Failed to start session.");
      setIsActive(false);
    }
  };

  useEffect(() => () => stopSession(), [stopSession]);

  return (
    <div className="flex flex-col h-full bg-orange-50/40 rounded-3xl p-8 border-4 border-dashed border-orange-200 overflow-hidden relative" onMouseUp={handleMouseUp}>
      {selectionBox && (
        <button
          onMouseDown={applyContext}
          style={{ left: `${selectionBox.x}px`, top: `${selectionBox.y}px` }}
          className="absolute z-[999] transform -translate-x-1/2 bg-[#CC5500] text-white px-5 py-2.5 rounded-full text-[11px] font-black uppercase tracking-widest shadow-2xl border border-white/20 hover:scale-105 transition-transform"
        >
          Ask about this 🧡
        </button>
      )}

      <div className="flex flex-col items-center justify-center py-6 text-center shrink-0">
        <div 
          className={`w-44 h-44 rounded-full flex items-center justify-center text-7xl mb-8 shadow-2xl transition-all duration-150 ${isActive ? 'bg-[#FF9933]' : 'bg-[#CC5500] text-white'}`}
          style={{ transform: isActive ? `scale(${1 + volume * 4})` : 'scale(1)' }}
        >
          {isActive ? '🕉️' : '🎙️'}
        </div>
        <h2 className="text-4xl font-bold text-[#CC5500] mb-4 shrink-0 serif">{isActive ? 'SikhSathi Listening' : 'Voice Dialogue'}</h2>
        <button onClick={isActive ? stopSession : startSession} className={`px-12 py-6 rounded-[2.5rem] font-black text-2xl shadow-2xl transition-all active:scale-95 ${isActive ? 'bg-red-500 text-white' : 'bg-gradient-to-br from-[#FF7722] to-[#CC5500] text-white'}`}>
          {isActive ? 'End Session' : 'Start Session'}
        </button>
        {error && <p className="mt-4 text-red-700 font-bold max-w-md mx-auto bg-white/90 p-3 rounded-xl border border-red-200 shadow-sm animate-shake text-sm">{error}</p>}
      </div>

      <div className="flex-1 overflow-y-auto mt-12 space-y-6 bg-white rounded-[2.5rem] p-10 border-2 border-orange-100 shadow-2xl relative min-h-[300px]">
        <div className="flex justify-between items-center sticky top-0 bg-white py-2 z-10 mb-6 border-b border-orange-50">
          <h3 className="text-[12px] uppercase tracking-[0.5em] text-[#CC5500] font-black">Spiritual Transcript</h3>
          {isActive && (
            <div className="flex gap-1.5 items-center">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-[10px] font-black text-green-600 uppercase">Live</span>
            </div>
          )}
        </div>
        
        {transcriptions.length === 0 && !isActive && !partialTranscript.user && !partialTranscript.model && (
          <p className="text-center text-orange-200 italic font-bold text-lg py-20">Begin your dialogue to see the reflection here.</p>
        )}

        {transcriptions.map((t, i) => (
          <div key={i} data-role={t.type} className={`flex flex-col gap-3 p-6 rounded-3xl animate-fade-in shadow-md ${t.type === 'user' ? 'bg-orange-50/80 ml-10 border border-orange-100' : 'bg-white border border-orange-200 mr-10'}`}>
            <span className={`text-[11px] font-black uppercase tracking-[0.3em] ${t.type === 'user' ? 'text-gray-600' : 'text-[#CC5500]'}`}>{t.type === 'user' ? 'You' : 'SikhSathi'}</span>
            <p className="text-[19px] leading-relaxed font-bold select-text text-orange-950">{t.text}</p>
          </div>
        ))}

        {partialTranscript.user && (
          <div className="flex flex-col gap-3 p-6 rounded-3xl animate-pulse bg-orange-50/40 ml-10 border border-dashed border-orange-200">
            <span className="text-[11px] font-black uppercase tracking-[0.3em] text-gray-500 italic">Listening...</span>
            <p className="text-[19px] leading-relaxed font-bold text-orange-900 opacity-60 italic">{partialTranscript.user}</p>
          </div>
        )}
        {partialTranscript.model && (
          <div className="flex flex-col gap-3 p-6 rounded-3xl animate-fade-in bg-white border-2 border-[#CC5500] mr-10 shadow-xl scripture-glow">
            <span className="text-[11px] font-black uppercase tracking-[0.3em] text-[#CC5500] animate-pulse">SikhSathi Speaking...</span>
            <p className="text-[19px] leading-relaxed font-bold select-text text-orange-950">{partialTranscript.model}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceSection;
