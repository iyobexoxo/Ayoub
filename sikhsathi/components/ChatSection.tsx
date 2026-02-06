
import React, { useState, useRef, useEffect } from 'react';
import { Message } from '../types';
import { getStreamingResponse } from '../services/geminiService';

interface ChatSectionProps {
  initialContext?: string | null;
  onClearContext?: () => void;
}

const ChatSection: React.FC<ChatSectionProps> = ({ initialContext, onClearContext }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isThinkingEnabled, setIsThinkingEnabled] = useState(false);
  const [isSearchEnabled, setIsSearchEnabled] = useState(false);
  const [activeContext, setActiveContext] = useState<string | null>(null);
  const [selectionBox, setSelectionBox] = useState<{ x: number, y: number, text: string } | null>(null);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialContext) {
      setActiveContext(initialContext);
      onClearContext?.();
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [initialContext, onClearContext]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectionBox(null);
      return;
    }

    const text = selection.toString().trim();
    if (!text) {
      setSelectionBox(null);
      return;
    }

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
      setActiveContext(selectionBox.text);
      setSelectionBox(null);
      window.getSelection()?.removeAllRanges();
      inputRef.current?.focus();
    }
  };

  const renderFormattedText = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (!part) return null;
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-black text-inherit underline decoration-orange-400/50 underline-offset-2">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    let finalPrompt = input;
    if (activeContext) {
      finalPrompt = `Regarding this specific point: "${activeContext}". Question: ${input}`;
    }

    const userMsg: Message = { role: 'user', text: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setActiveContext(null);
    setIsLoading(true);

    const modelMsg: Message = { 
      role: 'model', 
      text: '', 
      isThinking: isThinkingEnabled,
      groundingUrls: [] 
    };
    setMessages(prev => [...prev, modelMsg]);

    try {
      const stream = getStreamingResponse(finalPrompt, isThinkingEnabled, isSearchEnabled);
      let accumulatedText = '';
      let accumulatedUrls: Array<{ title: string, uri: string }> = [];
      
      for await (const chunk of stream) {
        accumulatedText += chunk.text;
        if (chunk.urls && chunk.urls.length > 0) {
          accumulatedUrls = [...accumulatedUrls, ...chunk.urls];
        }
        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1] = { 
            ...modelMsg, 
            text: accumulatedText,
            groundingUrls: accumulatedUrls
          };
          return newMessages;
        });
      }
    } catch (error) {
      setMessages(prev => {
        const newMessages = [...prev];
        newMessages[newMessages.length - 1] = { 
          ...modelMsg, 
          text: "Forgive me, dear companion, but an error occurred. **Waheguru** remains the only certainty. 🧡" 
        };
        return newMessages;
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-3xl shadow-2xl border border-orange-100 overflow-hidden relative" onMouseUp={handleMouseUp}>
      
      {selectionBox && (
        <button
          onMouseDown={applyContext}
          style={{ left: `${selectionBox.x}px`, top: `${selectionBox.y}px` }}
          className="absolute z-[999] transform -translate-x-1/2 bg-[#CC5500] text-white px-5 py-2.5 rounded-full text-[11px] font-black uppercase tracking-widest shadow-2xl animate-fade-in border border-white/20 hover:scale-105 transition-transform"
        >
          Ask about this 🧡
        </button>
      )}

      <div className="flex justify-center gap-4 py-3 bg-orange-50/50 border-b border-orange-100">
        <button 
          onClick={() => setIsThinkingEnabled(!isThinkingEnabled)}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
            isThinkingEnabled ? 'bg-amber-500 text-white shadow-lg saffron-glow' : 'bg-white text-orange-400 border border-orange-100'
          }`}
        >
          <span>🧠</span> Deep Reflection
        </button>
        <button 
          onClick={() => setIsSearchEnabled(!isSearchEnabled)}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
            isSearchEnabled ? 'bg-blue-600 text-white shadow-lg' : 'bg-white text-blue-300 border border-blue-100'
          }`}
        >
          <span>🌐</span> Web Discovery
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <div className="w-20 h-20 bg-orange-50 rounded-full flex items-center justify-center text-4xl mb-6 saffron-glow animate-pulse">🧡</div>
            <h3 className="text-3xl font-bold text-[#CC5500] mb-2 serif">Sat Sri Akal</h3>
            <p className="text-lg text-orange-950 max-w-sm leading-relaxed serif italic font-bold">
              Speak with SikhSathi. Highlight any text to ask a targeted question!
            </p>
          </div>
        )}
        
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`} data-role={msg.role}>
            <div className={`max-w-[92%] p-6 rounded-3xl shadow-lg border-2 ${
              msg.role === 'model' 
                ? 'border-orange-100 bg-white shadow-md text-orange-950 scripture-glow' 
                : 'bg-gradient-to-br from-[#CC5500] to-[#FF7722] text-white border-[#CC5500]'
            } ${msg.role === 'user' ? 'rounded-tr-none' : 'rounded-tl-none'}`}>
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className={`text-[9px] tracking-[0.2em] font-black px-2 py-0.5 rounded-full ${
                    msg.role === 'user' ? 'bg-white/30 text-white' : 'bg-[#CC5500] text-white'
                  }`}>
                    {msg.role === 'user' ? 'YOUR VOICE' : 'SIKHSATHI'}
                  </span>
                </div>
                <div className="whitespace-pre-wrap leading-relaxed text-[17px] serif font-bold select-text">
                  {renderFormattedText(msg.text) || "..."}
                </div>
                {msg.role === 'model' && msg.groundingUrls && msg.groundingUrls.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-orange-100 space-y-2">
                    <p className="text-[10px] font-black text-orange-800 uppercase tracking-widest">Discovery Sources:</p>
                    <div className="flex flex-wrap gap-2">
                      {msg.groundingUrls.map((link, idx) => (
                        <a key={idx} href={link.uri} target="_blank" rel="noopener noreferrer" className="text-[11px] bg-blue-50 text-blue-700 px-3 py-1 rounded-lg hover:bg-blue-100 transition-colors border border-blue-100 truncate max-w-[200px]">
                          🌐 {link.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className={`border-t transition-all duration-500 ${isSearchEnabled ? 'bg-blue-50/20' : 'bg-orange-50/40'}`}>
        {activeContext && (
          <div className="px-6 py-2 bg-orange-100/80 border-b border-orange-200 flex items-center justify-between animate-slide-up">
            <div className="flex items-center gap-2 overflow-hidden">
              <span className="text-[10px] font-black text-orange-800 uppercase shrink-0">Refining:</span>
              <p className="text-xs italic text-orange-900 truncate font-bold serif">"{activeContext}"</p>
            </div>
            <button onClick={() => setActiveContext(null)} className="ml-4 text-orange-600 hover:text-orange-800 text-lg">×</button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="p-6 flex gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isSearchEnabled ? "Search the web..." : "Ask SikhSathi..."}
            className={`flex-1 px-6 py-5 rounded-2xl border-2 bg-white shadow-inner transition-all font-black text-lg focus:outline-none text-black ${
              isSearchEnabled ? 'border-blue-200 focus:border-blue-500' : 'border-orange-200 focus:border-orange-500'
            }`}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className={`px-10 py-5 rounded-2xl text-white font-black shadow-xl active:scale-95 transition-all text-sm uppercase tracking-widest ${
              isSearchEnabled ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gradient-to-br from-[#FF7722] to-[#CC5500] hover:brightness-110'
            }`}
          >
            {isLoading ? '...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatSection;
