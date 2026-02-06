
import React, { useState } from 'react';
import { analyzeImage } from '../services/geminiService';

interface ImageSectionProps {
  onAskAboutText: (text: string) => void;
}

const ImageSection: React.FC<ImageSectionProps> = ({ onAskAboutText }) => {
  const [selectedImage, setSelectedImage] = useState<{ file: File; preview: string } | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [prompt, setPrompt] = useState('Examine this image and provide a reflection based on the **Guru Granth Sahib**.');
  const [selectionBox, setSelectionBox] = useState<{ x: number, y: number, text: string } | null>(null);

  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      setSelectionBox(null);
      return;
    }
    const text = selection.toString().trim();
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    
    let node: HTMLElement | null = selection.anchorNode as HTMLElement;
    let isInsightContent = false;
    while (node && node !== document.body) {
      if (node.getAttribute?.('data-role') === 'insight') {
        isInsightContent = true;
        break;
      }
      node = node.parentElement;
    }

    if (isInsightContent) {
      setSelectionBox({ x: rect.left + rect.width / 2, y: rect.top - 45, text });
    } else {
      setSelectionBox(null);
    }
  };

  const applyContext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectionBox) {
      onAskAboutText(selectionBox.text);
      setSelectionBox(null);
      window.getSelection()?.removeAllRanges();
    }
  };

  const handleAnalyze = async () => {
    if (!selectedImage) return;
    setIsLoading(true);
    try {
      const result = await analyzeImage(prompt, selectedImage.preview.split(',')[1], selectedImage.file.type);
      setAnalysis(result);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-3xl shadow-2xl border border-orange-100 overflow-y-auto p-10" onMouseUp={handleMouseUp}>
      {selectionBox && (
        <button
          onMouseDown={applyContext}
          style={{ left: `${selectionBox.x}px`, top: `${selectionBox.y}px` }}
          className="fixed z-[999] transform -translate-x-1/2 bg-[#CC5500] text-white px-5 py-2.5 rounded-full text-[11px] font-black uppercase shadow-2xl border border-white/20 hover:scale-105 transition-transform"
        >
          Ask about this 🧡
        </button>
      )}

      <h2 className="text-4xl font-bold text-[#CC5500] text-center mb-10">Visual Reflection</h2>
      <div className="flex flex-col items-center gap-10 w-full max-w-2xl mx-auto">
        <div className="w-full min-h-[300px] border-4 border-dashed border-orange-200 rounded-[2.5rem] flex flex-col items-center justify-center bg-orange-50/30 overflow-hidden relative">
          {selectedImage ? <img src={selectedImage.preview} className="w-full h-full object-contain p-4" /> : <p className="text-orange-900/60 font-black">Upload a spiritual image</p>}
          <input type="file" accept="image/*" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              const r = new FileReader();
              r.onloadend = () => setSelectedImage({ file: f, preview: r.result as string });
              r.readAsDataURL(f);
            }
          }} className="absolute inset-0 opacity-0 cursor-pointer" />
        </div>
        
        {selectedImage && <button onClick={handleAnalyze} disabled={isLoading} className="w-full py-6 bg-gradient-to-br from-[#FF7722] to-[#CC5500] text-white rounded-3xl font-black shadow-2xl uppercase tracking-widest">{isLoading ? 'Seeking Insight...' : 'Begin Reflection'}</button>}
        
        {analysis && (
          <div data-role="insight" className="w-full p-10 bg-orange-50/40 rounded-[3rem] border-2 border-orange-200 shadow-2xl animate-fade-in scripture-glow">
            <h3 className="text-[11px] uppercase tracking-[0.4em] text-[#CC5500] font-black mb-6">Insight</h3>
            <p className="text-[18px] leading-relaxed serif italic text-amber-950 font-bold select-text">{analysis}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImageSection;
