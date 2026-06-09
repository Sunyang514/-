import { useState, useEffect } from "react";
import { AtmosphereConfig, TimeOfDay, InkStroke, PoemAnalysis } from "./types";
import { ShanshuiCanvas } from "./components/ShanshuiCanvas";
import { ControlPanel } from "./components/ControlPanel";
import { PoetryAI } from "./components/PoetryAI";
import { shanshuiSynth } from "./utils/audio";
import { 
  Sparkles, Compass, EyeOff, Music, Volume2, Info, BookOpen, Heart
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

const INITIAL_ATMOSPHERE: AtmosphereConfig = {
  windSpeed: 0.35,
  windAngle: 0, // Left to right
  mistDensity: 0.55,
  mistSpeed: 0.2,
  timeOfDay: TimeOfDay.NOON,
  rainIntensity: 0.0,
  horseState: "grazing",
  soundscapesEnabled: false, // Default false until user explicitly interactive triggers
};

export default function App() {
  const [config, setConfig] = useState<AtmosphereConfig>(INITIAL_ATMOSPHERE);
  const [inkStrokes, setInkStrokes] = useState<InkStroke[]>([]);
  const [paintMode, setPaintMode] = useState<boolean>(false);
  const [brushColor, setBrushColor] = useState<string>("#0a0a0a");
  const [brushSize, setBrushSize] = useState<number>(6);
  
  // Show/Hide controllers (Zen contemplation mode)
  const [zenMode, setZenMode] = useState<boolean>(false);
  
  // Active AI poetry analysis info shown on side status card
  const [activeAnalysis, setActiveAnalysis] = useState<PoemAnalysis | null>({
    text: "行到水穷处，坐看云起时。",
    translation: "漫步走到山水的尽头，索性席地而坐，静静看群山深处的云雾舒卷、缓缓升腾。此境无风无浪，天地得妙，心旷神怡。",
    mood: "禅意清旷",
    recommendations: {
      windSpeed: 0.15,
      mistDensity: 0.75,
      timeOfDay: TimeOfDay.NOON,
      rainIntensity: 0.0,
      horseState: "grazing"
    }
  });

  const [audioPromptDismissed, setAudioPromptDismissed] = useState(false);

  // Auto-play ambient pluck at initial load following interactive setup
  const enableSoundOnConsent = () => {
    setConfig(prev => ({ ...prev, soundscapesEnabled: true }));
    try {
      shanshuiSynth.playPluck();
    } catch (err) {
      console.warn("Could not play initial pluck on audio node consent:", err);
    }
    setAudioPromptDismissed(true);
  };

  const skipSoundConsent = () => {
    setAudioPromptDismissed(true);
  };

  const handleApplyConfig = (newConfig: AtmosphereConfig, poemResult?: PoemAnalysis) => {
    setConfig(newConfig);
    if (poemResult) {
      setActiveAnalysis(poemResult);
    }
  };

  const handleAddStroke = (newStroke: InkStroke) => {
    setInkStrokes(prev => [...prev, newStroke]);
  };

  const handleClearStrokes = () => {
    setInkStrokes([]);
    shanshuiSynth.playPluck(130.81); // low gong note
  };

  return (
    <div className="min-h-screen bg-[#f5f2e9] text-stone-800 flex flex-col font-serif select-none selection:bg-amber-100 overflow-x-hidden relative" id="applet-main-container">
      
      {/* Background waterwash pattern style overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-20 bg-[radial-gradient(#d6ccc2_1px,transparent_1px)] [background-size:16px_16px]" />

      {/* Elegant Header */}
      <header className="w-full bg-[#fcfaf2]/90 border-b border-stone-200/60 sticky top-0 z-40 backdrop-blur" id="app-header">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="font-calligraphy text-3xl font-bold tracking-widest text-stone-900 leading-none" id="branding-title">
              墨境山水
            </span>
            <div className="px-2 py-0.5 border border-red-800 text-red-800 text-[10px] font-sans font-bold rounded mt-1 shadow-sm shrink-0">
              交互手卷
            </div>
          </div>
          
          <div className="hidden sm:flex items-center gap-6 text-xs text-stone-500 font-sans">
            <span className="flex items-center gap-1.5" title="第一个视频素材的云雾流动效果">
              <span className="w-2 h-2 rounded-full bg-stone-300 inline-block animate-pulse" />
              云雾流动
            </span>
            <span className="flex items-center gap-1.5" title="第二个视频素材的白马喝水效果">
              <span className="w-2 h-2 rounded-full bg-stone-500 inline-block animate-pulse" />
              白马起涟
            </span>
            <span className="flex items-center gap-1.5" title="第三个视频素材的柳枝和小草摇曳效果">
              <span className="w-2 h-2 rounded-full bg-stone-700 inline-block animate-pulse" />
              杨柳摇风
            </span>
          </div>
        </div>
      </header>

      {/* Main Interactive Screen with Responsive Grids */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 flex flex-col lg:flex-row gap-6 relative z-10 z-index" id="canvas-main-viewport">
        
        {/* LEFT COLUMN: THE INTERACTIVE RENDERING CANVAS */}
        <div className="flex-1 flex flex-col gap-4 min-w-0" id="main-rendering-canvas-column">
          
          {/* Zen View Indicator bar */}
          {zenMode && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between bg-stone-800 px-4 py-2 rounded-xl text-stone-200 text-xs font-sans shadow"
              id="zen-banner-indicator"
            >
              <span className="flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-amber-400 animate-spin" />
                忘我观棋，万象由风。轻抚波面可触发涟漪，抚摸白马可饮水，亦可持笔书画。
              </span>
              <button
                id="exit-zen-btn"
                onClick={() => setZenMode(false)}
                className="flex items-center gap-1 hover:text-amber-300 transition-colors uppercase font-bold text-[10px] tracking-wider cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                退出观赏
              </button>
            </motion.div>
          )}

          {/* Core Interactive Ink-Wash Shanshui Canvas */}
          <div className="w-full relative shrink-0" id="core-rendering-canvas-wrapper">
            <ShanshuiCanvas 
              config={config} 
              inkStrokes={inkStrokes}
              onAddStroke={handleAddStroke}
              paintMode={paintMode}
              brushColor={brushColor}
              brushSize={brushSize}
            />

            {/* Float Paint overlay indicator */}
            {paintMode && (
              <div className="absolute top-4 left-4 bg-amber-800/90 text-amber-50 rounded-full px-3.5 py-1.5 text-xs font-sans font-bold flex items-center gap-1.5 shadow-md pointer-events-none" id="paint-float-notif">
                <Sparkles className="w-3 h-3 text-amber-300 animate-pulse" />
                提笔临摹中...
              </div>
            )}
          </div>

          {/* Poetic & Literary AI scroll underneath (Hide in Zen view for sheer focus) */}
          <AnimatePresence>
            {!zenMode && (
              <motion.div
                initial={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                id="poetry-ai-section-wrapper"
              >
                <PoetryAI currentConfig={config} onApplyConfig={handleApplyConfig} />
              </motion.div>
            )}
          </AnimatePresence>

        </div>

        {/* RIGHT COLUMN: INTERACTIVE CONTROLLERS AND STYLES COCKPIT */}
        <AnimatePresence>
          {!zenMode && (
            <motion.div 
              initial={{ opacity: 0, x: 25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 25 }}
              transition={{ duration: 0.35 }}
              className="w-full lg:w-[350px] flex flex-col gap-5 shrink-0"
              id="cockpit-control-column"
            >
              {/* Detailed Active Poem Mood Analysis Card */}
              {activeAnalysis && (
                <div className="bg-gradient-to-br from-amber-50 to-stone-100 p-4 rounded-xl border border-stone-200/80 shadow-sm flex flex-col gap-2" id="current-active-atmosphere-card">
                  <div className="flex items-center gap-1.5 text-xs text-stone-500 font-sans">
                    <BookOpen className="w-3.5 h-3.5 text-stone-400" />
                    <span>当前临摹意境</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="font-serif text-lg font-bold text-amber-900">{activeAnalysis.text.slice(0, 10)}...</span>
                    <span className="bg-red-50 border border-red-200 text-red-700 text-[10px] font-sans px-1.5 py-0.5 rounded shadow-sm font-bold">
                      {activeAnalysis.mood}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed font-serif mt-1 border-t border-stone-200/40 pt-2 text-justify">
                    {activeAnalysis.translation}
                  </p>
                </div>
              )}

              {/* Dynamic physics slider controller */}
              <ControlPanel 
                config={config} 
                onChangeConfig={setConfig}
                paintMode={paintMode}
                setPaintMode={setPaintMode}
                brushColor={brushColor}
                setBrushColor={setBrushColor}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                onClearStrokes={handleClearStrokes}
                onToggleZen={() => setZenMode(true)}
                strokeCount={inkStrokes.length}
              />
            </motion.div>
          )}
        </AnimatePresence>

      </main>

      {/* ⚠️ browser compliance audio trigger overlay popup */}
      <AnimatePresence>
        {!audioPromptDismissed && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-md" 
            id="audio-prompt-modal"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#fcfaf2] border-2 border-stone-800 p-6 rounded-2xl max-w-sm w-full shadow-2xl flex flex-col gap-4 text-center justify-center items-center"
              id="audio-modal-content"
            >
              <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center animate-bounce mb-1">
                <Music className="w-6 h-6 text-amber-800" />
              </div>
              
              <div className="flex flex-col gap-1">
                <h3 className="font-serif text-lg font-bold text-stone-900">开启古琴雅奏与天地风吟？</h3>
                <p className="text-xs text-stone-500 font-sans leading-relaxed">
                  本画卷内置基于 Web Audio 生成的古典古筝琴弦，可随风力流动变幻音，轻抚湖水或书写时亦可听其鸣。
                </p>
              </div>

              <div className="flex flex-col w-full gap-2 mt-2">
                <button
                  id="consent-audio-yes"
                  onClick={enableSoundOnConsent}
                  className="w-full bg-stone-900 hover:bg-stone-800 text-stone-100 font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  开启画中声音
                </button>
                <button
                  id="consent-audio-no"
                  onClick={skipSoundConsent}
                  className="w-full hover:bg-stone-100 text-stone-500 font-medium py-2 rounded-lg text-xs transition-all active:scale-95 cursor-pointer"
                >
                  暂不开启
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Decorative footer */}
      <footer className="bg-stone-100/50 py-5 border-t border-stone-200/40 mt-auto text-center text-[10px] text-stone-400 font-sans" id="app-footer-bar">
        <div className="flex items-center justify-center gap-2 mb-1">
          <Heart className="w-3 h-3 text-red-500 animate-pulse fill-red-500" />
          <span>意境写意山水交互手卷 ✵ 国画美学</span>
        </div>
        <span>三视频重合：1. 晨峦叠翠云流动 2. 岸畔饮骏起涟漪 3. 柳拂春风草吐青</span>
      </footer>

    </div>
  );
}
