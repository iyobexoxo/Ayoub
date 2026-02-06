
import React, { useState } from 'react';
import { AppMode } from './types';
import Header from './components/Header';
import ChatSection from './components/ChatSection';
import VoiceSection from './components/VoiceSection';
import ImageSection from './components/ImageSection';

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.DIALOGUE);
  const [pendingContext, setPendingContext] = useState<string | null>(null);

  const handleSetContextAndSwitch = (context: string) => {
    setPendingContext(context);
    setMode(AppMode.DIALOGUE);
  };

  return (
    <div className="min-h-screen flex flex-col max-w-4xl mx-auto bg-[#fffaf0] shadow-2xl border-x border-orange-100">
      <Header currentMode={mode} onModeChange={setMode} />
      
      <main className="flex-1 overflow-hidden relative p-4 flex flex-col">
        {mode === AppMode.DIALOGUE && (
          <ChatSection 
            initialContext={pendingContext} 
            onClearContext={() => setPendingContext(null)} 
          />
        )}
        {mode === AppMode.VOICE_LIVE && (
          <VoiceSection onAskAboutText={handleSetContextAndSwitch} />
        )}
        {mode === AppMode.IMAGE_ANALYSIS && (
          <ImageSection onAskAboutText={handleSetContextAndSwitch} />
        )}
      </main>

      <footer className="p-8 text-center border-t border-orange-50 bg-orange-50/20">
        <p className="text-sm text-orange-900/70 font-bold serif italic mb-2">
          "The True Guru is the Giver of Peace; He is the Treasury of Excellence."
        </p>
        <p className="text-xs text-orange-800/60 max-w-lg mx-auto leading-relaxed mb-4">
          SikhSathi is your AI companion. While I draw from authorized scriptures, always consult the living Guru Granth Sahib and the local Sangat for final guidance.
        </p>
        <div className="flex justify-center gap-4 text-[11px] font-black text-[#CC5500] uppercase tracking-[0.2em] opacity-80">
          <span>☬ Waheguru Ji Ka Khalsa</span>
          <span className="text-orange-200">|</span>
          <span>Waheguru Ji Ki Fateh ☬</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
