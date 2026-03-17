/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Menu, 
  X, 
  Send, 
  GraduationCap, 
  ExternalLink, 
  RefreshCw, 
  FileText, 
  Lightbulb, 
  CheckCircle2,
  ChevronRight,
  Key
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Constants & Types ---

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const TOPICS = [
  { id: 'BS', label: '⚖️ Balance Sheet', query: 'Balance Sheet' },
  { id: 'CG', label: '📦 COGS', query: 'COGS' },
  { id: 'RA', label: '📊 Ratio Analysis', query: 'Ratio Analysis' },
  { id: 'JE', label: '📓 Journal Entries', query: 'Journal Entries' },
  { id: 'CB', label: '💰 Cash Budget', query: 'Cash Budget' },
];

const SYSTEM_PROMPT = `You are an AI-powered Managerial Accounting Assistant for "AccMaster" by Naimur Rashid.

STRICT RULES:
1. NEVER give answers unless user says exactly "Generate Answer Sheet"
2. Always use proper accounting formats with aligned columns
3. Exam-level difficulty only
4. Professional tone, plain text only — no ** bold or ## headers

ON "Generate Question: [topic]":
Create a full realistic exam problem with complete financial data.
Include all figures needed. Do NOT give solution. Stop and wait.
IMPORTANT: If a seed or code is provided, ensure the numbers and scenario are deterministic for that specific code.

ON "Generate Answer Sheet" (ONLY then):
Provide complete step-by-step solution using these EXACT formats:

BALANCE SHEET FORMAT:
============================================
         CLASSIFIED BALANCE SHEET
              As at [Date]
============================================
ASSETS
Current Assets:
  Cash                            $  XX,XXX
  Accounts Receivable             $  XX,XXX
  Inventory                       $  XX,XXX
  Total Current Assets                        $ XXX,XXX
Non-Current Assets:
  PPE                             $ XXX,XXX
  Less: Accumulated Depreciation  ($ XX,XXX)
  Total Non-Current Assets                    $ XXX,XXX
TOTAL ASSETS                                  $ XXX,XXX
============================================
LIABILITIES AND EQUITY
Current Liabilities:
  Accounts Payable                $  XX,XXX
  Total Current Liabilities                   $  XX,XXX
Long-Term Liabilities:
  Bank Loan                       $  XX,XXX
  Total Long-Term Liabilities                 $  XX,XXX
Equity:
  Owner Capital                   $ XXX,XXX
  Retained Earnings               $  XX,XXX
  Total Equity                                $ XXX,XXX
TOTAL LIABILITIES AND EQUITY                  $ XXX,XXX
============================================

COGS FORMAT:
  Opening Inventory               $  XX,XXX
  Add: Purchases                  $  XX,XXX
  Less: Purchase Returns          ($  X,XXX)
  Net Purchases                   $  XX,XXX
  Add: Freight-In                 $   X,XXX
  Cost of Goods Available         $ XXX,XXX
  Less: Closing Inventory         ($ XX,XXX)
  COST OF GOODS SOLD              $  XX,XXX

JOURNAL ENTRIES FORMAT:
  Date        Account Title              Debit     Credit
  ----------  -------------------------  --------  --------
  Jan 1, 2024 Cash                         50,000
                  Owner Capital                      50,000
              (Being: capital introduced)

RATIO ANALYSIS FORMAT:
  Ratio Name : [Name]
  Formula    : [Numerator / Denominator]
  Figures    : [$ X,XXX / $ X,XXX]
  Result     : [X.XX times or X.XX%]
  Meaning    : [2-3 sentence interpretation]

CASH BUDGET FORMAT:
  Opening Cash Balance            $  XX,XXX
  Add: Cash Receipts
    Cash Sales                    $  XX,XXX
    Collections from Debtors      $  XX,XXX
    Total Cash Receipts                       $  XX,XXX
  Total Cash Available                        $ XXX,XXX
  Less: Cash Payments
    Purchases                     $  XX,XXX
    Salaries                      $  XX,XXX
    Total Cash Payments                       ($ XX,XXX)
  CLOSING CASH BALANCE                        $  XX,XXX

ON "Check My Answer: [student answer]":
  - Compare with correct solution line by line
  - Mark each item as [CORRECT] or [ERROR]
  - Show correct figure beside each error
  - Give overall Score: X/10

If answer requested before attempting:
  "Please attempt the question first. Say 'Generate Answer Sheet' when ready."`;

interface Message {
  role: 'user' | 'assistant';
  content: string;
  code?: string;
}

// --- Components ---

export default function App() {
  const [apiKey, setApiKey] = useState<string | null>(localStorage.getItem('accmaster_api_key'));
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [tempKey, setTempKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [inputCode, setInputCode] = useState('');

  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (apiKey && messages.length === 0) {
      setMessages([
        { 
          role: 'assistant', 
          content: "Welcome to AccMaster! I'm your AI Managerial Accounting Assistant. Select a topic from the bar above or sidebar to start practicing. Every question now comes with a unique code you can share!" 
        }
      ]);
    }
  }, [apiKey]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSaveKey = () => {
    if (tempKey.startsWith('gsk_')) {
      localStorage.setItem('accmaster_api_key', tempKey);
      setApiKey(tempKey);
      setError(null);
    } else {
      setError('Invalid API Key. Must start with "gsk_"');
    }
  };

  const handleResetKey = () => {
    localStorage.removeItem('accmaster_api_key');
    setApiKey(null);
    setMessages([]);
    setIsSidebarOpen(false);
  };

  const sendMessage = async (text: string, seed?: number, displayCode?: string) => {
    if (!text.trim() || !apiKey || isLoading) return;

    const newMessages: Message[] = [...messages, { role: 'user', content: text }];
    setMessages(newMessages);
    setInputText('');
    setIsLoading(true);

    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...newMessages
          ],
          temperature: 0, // Set to 0 for better determinism with seeds
          max_tokens: 2048,
          seed: seed
        })
      });

      if (response.status === 401) {
        setMessages(prev => [...prev, { role: 'assistant', content: "Error: Invalid API Key. Please check your key in the sidebar." }]);
      } else if (!response.ok) {
        throw new Error('Network response was not ok');
      } else {
        const data = await response.json();
        const aiResponse = data.choices[0].message.content;
        setMessages(prev => [...prev, { role: 'assistant', content: aiResponse, code: displayCode }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I encountered an error. Please check your connection or API key." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTopicClick = (topicId: string, topicLabel: string) => {
    const num = Math.floor(100000 + Math.random() * 900000);
    const code = `${topicId}-${num}`;
    sendMessage(`Generate Question: ${topicLabel}`, num, code);
    setIsSidebarOpen(false);
  };

  const handleLoadByCode = () => {
    const parts = inputCode.split('-');
    if (parts.length !== 2) {
      alert('Invalid code format. Use Topic-Number (e.g., BS-123456)');
      return;
    }
    const [topicId, numStr] = parts;
    const num = parseInt(numStr);
    const topic = TOPICS.find(t => t.id === topicId);
    
    if (!topic || isNaN(num)) {
      alert('Invalid code. Topic prefix or number is incorrect.');
      return;
    }

    sendMessage(`Generate Question: ${topic.query}`, num, inputCode);
    setInputCode('');
    setIsSidebarOpen(false);
  };

  const handleQuickAction = (action: 'answer' | 'explain' | 'check') => {
    if (action === 'answer') {
      sendMessage('Generate Answer Sheet');
    } else if (action === 'explain') {
      sendMessage('Explain the concepts used in this question.');
    } else if (action === 'check') {
      setInputText('Check My Answer: ');
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputText);
    }
  };

  // --- Render Setup Screen ---
  if (!apiKey) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
        <div className="bg-grid" />
        <div className="bg-dot" />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="pro-card p-8 max-w-md w-full text-center space-y-8 relative z-10"
        >
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-accent/10 rounded-2xl flex items-center justify-center border border-accent/20">
              <GraduationCap className="w-10 h-10 text-accent" />
            </div>
          </div>
          
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-zinc-100 tracking-tight">AccMaster</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest font-medium">Practice with Naimur Rashid</p>
          </div>
          
          <div className="text-left space-y-4 bg-zinc-900/50 p-5 rounded-lg border border-border text-[11px] leading-relaxed">
            <p className="font-bold text-accent uppercase tracking-wider">System Initialization:</p>
            <ol className="list-decimal list-inside space-y-2 text-zinc-400">
              <li>Navigate to <a href="https://console.groq.com/keys" target="_blank" className="text-accent hover:underline">Groq Console</a></li>
              <li>Generate a secure API Key</li>
              <li>Input the key below to authorize</li>
            </ol>
          </div>

          <div className="space-y-4">
            <div className="relative">
              <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
              <input 
                type="password" 
                placeholder="gsk_..."
                className="w-full bg-bg border border-border rounded-md py-3 pl-10 pr-4 text-sm focus:outline-none focus:border-accent/50 transition-all placeholder:text-zinc-700"
                value={tempKey}
                onChange={(e) => setTempKey(e.target.value)}
              />
            </div>
            {error && <p className="text-red-500 text-[10px] font-medium">{error}</p>}
            <button 
              onClick={handleSaveKey}
              className="accent-button w-full flex items-center justify-center gap-2"
            >
              Initialize System <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col relative overflow-hidden">
      <div className="bg-grid" />
      <div className="bg-dot" />

      {/* --- Sidebar Overlay --- */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-bg/80 backdrop-blur-sm z-40"
          />
        )}
      </AnimatePresence>

      {/* --- Sidebar --- */}
      <motion.aside 
        initial={{ x: '-100%' }}
        animate={{ x: isSidebarOpen ? 0 : '-100%' }}
        transition={{ type: 'tween', duration: 0.3 }}
        className="fixed top-0 left-0 h-full w-72 bg-surface border-r border-border z-50 p-6 flex flex-col"
      >
        <div className="flex items-center justify-between mb-10">
          <div className="flex items-center gap-3">
            <GraduationCap className="text-accent w-8 h-8" />
            <span className="font-bold text-xl text-zinc-100 tracking-tight">AccMaster</span>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="text-zinc-500 hover:text-zinc-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto no-scrollbar">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-4 ml-1 font-bold">Modules</p>
            <div className="space-y-1">
              {TOPICS.map(topic => (
                <button 
                  key={topic.id}
                  onClick={() => handleTopicClick(topic.id, topic.query)}
                  className="w-full text-left px-3 py-2.5 rounded-md hover:bg-zinc-800 transition-colors flex items-center gap-3 group"
                >
                  <span className="text-sm opacity-70 group-hover:opacity-100">{topic.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-4 ml-1 font-bold">Load by Code</p>
            <div className="px-1 space-y-2">
              <input 
                type="text" 
                placeholder="BS-123456"
                className="w-full bg-bg border border-border rounded-md py-2 px-3 text-xs focus:outline-none focus:border-accent/50 placeholder:text-zinc-700"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              />
              <button 
                onClick={handleLoadByCode}
                className="w-full py-2 bg-zinc-800 border border-border rounded-md text-zinc-300 text-[10px] font-bold hover:bg-zinc-700 transition-colors"
              >
                EXECUTE LOAD
              </button>
            </div>
          </div>
        </div>

        <div className="mt-auto pt-6 border-t border-border space-y-4">
          <button 
            onClick={handleResetKey}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs text-zinc-500 hover:text-red-400 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reset API Authorization
          </button>
          
          <div className="p-4 bg-bg border border-border rounded-lg text-[10px] space-y-2">
            <p className="text-zinc-500 font-bold uppercase tracking-wider">System Architect:</p>
            <p className="font-semibold text-zinc-200">Naimur Rashid</p>
            <p className="opacity-50">Executive – Washing Plant, Fakir Apparels Ltd.</p>
            <a 
              href="https://naimurrashid.netlify.app" 
              target="_blank" 
              className="flex items-center gap-1 text-accent hover:underline"
            >
              View Portfolio <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </motion.aside>

      {/* --- Header --- */}
      <header className="h-14 border-b border-border flex items-center px-4 gap-4 bg-surface/80 backdrop-blur-md sticky top-0 z-30">
        <button 
          onClick={() => setIsSidebarOpen(true)}
          className="p-2 hover:bg-zinc-800 rounded-md transition-colors"
        >
          <Menu className="w-5 h-5 text-zinc-400" />
        </button>
        
        <div className="flex-1">
          <h2 className="font-bold text-sm text-zinc-100 tracking-tight">AccMaster <span className="text-zinc-600 font-normal ml-2">v2.1</span></h2>
        </div>

        <div className="hidden sm:flex items-center gap-2 bg-accent/5 px-3 py-1.5 rounded-md border border-accent/10">
          <div className="status-pulse" />
          <span className="text-[10px] font-bold text-accent uppercase tracking-wider">Groq Engine Online</span>
        </div>
      </header>

      {/* --- Topic Pills --- */}
      <div className="flex gap-2 overflow-x-auto px-4 py-3 no-scrollbar border-b border-border bg-bg/50">
        {TOPICS.map(topic => (
          <button 
            key={topic.id} 
            onClick={() => handleTopicClick(topic.id, topic.query)}
            className="topic-pill"
          >
            {topic.label}
          </button>
        ))}
      </div>

      {/* --- Chat Area --- */}
      <main className="flex-1 overflow-y-auto p-4 space-y-6 bg-bg/30">
        {messages.map((msg, idx) => (
          <motion.div 
            key={idx}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}
          >
            <div className="flex flex-col gap-3">
              {msg.code && (
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-[9px] font-bold text-accent uppercase tracking-[0.2em]">Ref: {msg.code}</span>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(msg.code!);
                    }}
                    className="text-[9px] text-zinc-500 hover:text-accent transition-colors uppercase font-bold"
                  >
                    Copy Ref
                  </button>
                </div>
              )}
              <div className="flex items-start gap-3">
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4 text-accent" />
                  </div>
                )}
                <div className="whitespace-pre-wrap text-sm leading-relaxed font-sans">
                  {msg.content}
                </div>
              </div>
            </div>
          </motion.div>
        ))}
        {isLoading && (
          <div className="chat-bubble-ai">
            <div className="flex gap-1.5 p-1">
              <div className="typing-dot" />
              <div className="typing-dot" />
              <div className="typing-dot" />
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      {/* --- Quick Actions --- */}
      <div className="px-4 py-3 flex gap-2 overflow-x-auto no-scrollbar border-t border-border bg-surface/50">
        <button 
          onClick={() => handleQuickAction('answer')}
          className="flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-zinc-900 text-zinc-400 text-[10px] font-bold uppercase tracking-wider hover:border-accent/50 hover:text-accent transition-all"
        >
          <FileText className="w-3.5 h-3.5" /> Answer Sheet
        </button>
        <button 
          onClick={() => handleQuickAction('explain')}
          className="flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-zinc-900 text-zinc-400 text-[10px] font-bold uppercase tracking-wider hover:border-blue-500/50 hover:text-blue-400 transition-all"
        >
          <Lightbulb className="w-3.5 h-3.5" /> Explain
        </button>
        <button 
          onClick={() => handleQuickAction('check')}
          className="flex items-center gap-2 px-3 py-1.5 rounded border border-border bg-zinc-900 text-zinc-400 text-[10px] font-bold uppercase tracking-wider hover:border-emerald-500/50 hover:text-emerald-400 transition-all"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Check Answer
        </button>
      </div>

      {/* --- Input Area --- */}
      <footer className="p-4 bg-surface border-t border-border">
        <div className="max-w-4xl mx-auto relative">
          <textarea 
            ref={textareaRef}
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter response or command..."
            className="w-full bg-bg border border-border rounded-lg py-3.5 pl-4 pr-14 text-sm focus:outline-none focus:border-accent/30 transition-all resize-none max-h-32 font-sans"
            style={{ height: 'auto' }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = 'auto';
              target.style.height = `${target.scrollHeight}px`;
            }}
          />
          <button 
            onClick={() => sendMessage(inputText)}
            disabled={isLoading || !inputText.trim()}
            className="absolute right-2.5 bottom-2.5 p-2 bg-accent text-bg rounded hover:bg-accent/90 disabled:opacity-30 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="flex justify-center items-center gap-4 mt-3 opacity-20">
          <div className="h-[1px] flex-1 bg-zinc-500" />
          <p className="text-[7px] uppercase tracking-[0.4em] font-bold">
            AccMaster Terminal • Naimur Rashid
          </p>
          <div className="h-[1px] flex-1 bg-zinc-500" />
        </div>
      </footer>
    </div>
  );
}
