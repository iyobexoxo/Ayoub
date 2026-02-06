
import React from 'react';
import { AppMode } from '../types';

interface HeaderProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
}

const Header: React.FC<HeaderProps> = ({ currentMode, onModeChange }) => {
  const modes = [
    { id: AppMode.DIALOGUE, label: 'Dialogue', icon: '💬' },
    { id: AppMode.VOICE_LIVE, label: 'Speak', icon: '🗣️' },
    { id: AppMode.IMAGE_ANALYSIS, label: 'Reflect', icon: '🖼️' },
  ];

  return (
    <header className="bg-gradient-to-r from-[#FF7722] to-[#FF9933] text-white p-6 rounded-b-[40px] shadow-xl border-b-4 border-[#CC5500]">
      <div className="flex flex-col items-center mb-6">
        <div className="flex items-center gap-4 mb-1">
          <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center text-3xl backdrop-blur-sm border border-white/30">🪯</div>
          <h1 className="text-4xl font-bold tracking-tight text-white drop-shadow-md">SikhSathi</h1>
        </div>
        <p className="text-sm font-medium italic text-orange-100 opacity-90">Your companion in devotion and discovery</p>
      </div>
      
      <nav className="flex justify-center flex-wrap gap-4">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => onModeChange(m.id)}
            className={`px-8 py-3 rounded-2xl text-sm font-black transition-all duration-300 flex items-center gap-2 ${
              currentMode === m.id
                ? 'bg-white text-[#CC5500] shadow-lg transform scale-105'
                : 'bg-black/10 hover:bg-black/20 text-white border border-white/20'
            }`}
          >
            <span>{m.icon}</span>
            {m.label}
          </button>
        ))}
      </nav>
    </header>
  );
};

export default Header;
