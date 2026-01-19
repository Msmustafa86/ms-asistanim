import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X, Activity, Loader2 } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration, Tool } from '@google/genai';
import { Contact, Deal, Unit, FeeType } from '../types';
import { base64ToUint8Array, createBlob, decodeAudioData, generateId } from '../utils';

interface VoiceAssistantProps {
  contacts: Contact[];
  deals: Deal[];
  onAddDeal: (deal: Deal) => void;
  onAddContact: (contact: Contact) => void;
  onDeleteDeal: (id: string) => void;
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ contacts, deals, onAddDeal, onAddContact, onDeleteDeal }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'listening' | 'speaking'>('idle');
  const [volume, setVolume] = useState(0);

  // Audio Contexts & Refs
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sessionRef = useRef<any>(null); // Type 'LiveSession' is inferred at runtime
  const nextStartTimeRef = useRef<number>(0);
  const audioQueueRef = useRef<AudioBufferSourceNode[]>([]);

  // Safety check: If no API key is present, do not render the assistant
  const hasApiKey = !!process.env.API_KEY;
  if (!hasApiKey) {
      return null;
  }

  // Cleanup function to stop audio and disconnect
  const stopSession = () => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (inputContextRef.current) {
      inputContextRef.current.close();
      inputContextRef.current = null;
    }
    if (outputContextRef.current) {
      outputContextRef.current.close();
      outputContextRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    
    // Stop playing audio
    audioQueueRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    audioQueueRef.current = [];

    setIsActive(false);
    setStatus('idle');
    setVolume(0);
  };

  const startSession = async () => {
    try {
      setStatus('connecting');
      setIsActive(true);

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      // Define Tools
      const addDealTool: FunctionDeclaration = {
        name: 'add_deal',
        description: 'Add a new brokerage deal/contract.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            packerName: { type: Type.STRING, description: 'Name of the supplier/packer' },
            buyerName: { type: Type.STRING, description: 'Name of the buyer' },
            productName: { type: Type.STRING, description: 'Product name (e.g., Ceviz, Badem)' },
            quantity: { type: Type.NUMBER, description: 'Quantity amount' },
            quantityUnit: { type: Type.STRING, description: 'Unit (kg or lb)', enum: ['kg', 'lb'] },
            price: { type: Type.NUMBER, description: 'Price amount' },
            priceUnit: { type: Type.STRING, description: 'Price unit (kg or lb)', enum: ['kg', 'lb'] },
            contractNo: { type: Type.STRING, description: 'Contract number if available' },
          },
          required: ['packerName', 'buyerName', 'productName', 'quantity', 'price'],
        },
      };

      const addContactTool: FunctionDeclaration = {
        name: 'create_contact',
        description: 'Create a new contact (packer or buyer).',
        parameters: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            type: { type: Type.STRING, enum: ['packer', 'buyer'] },
            country: { type: Type.STRING },
          },
          required: ['name', 'type'],
        },
      };

      const deleteLastDealTool: FunctionDeclaration = {
        name: 'delete_last_deal',
        description: 'Deletes the most recently added deal/contract. Use this if the user wants to undo the last addition.',
        parameters: {
            type: Type.OBJECT,
            properties: {},
        }
      };

      // Connect
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: {
             parts: [{
                 text: `You are 'MS Asistanım', a helpful voice assistant for a professional broker. 
                 You speak Turkish. 
                 Current Date: ${new Date().toLocaleDateString()}
                 
                 EXISTING DATA CONTEXT:
                 Contacts: ${JSON.stringify(contacts.map(c => ({ id: c.id, name: c.name, type: c.type })))}
                 Deals Summary: ${JSON.stringify(deals.map(d => ({ 
                     id: d.id, 
                     packer: contacts.find(c => c.id === d.packerId)?.name,
                     buyer: contacts.find(c => c.id === d.buyerId)?.name,
                     product: d.product.name,
                     qty: d.quantity + d.quantityUnit,
                     contractNo: d.contractNo
                 })))}

                 Rules:
                 1. If user wants to add a deal, check if contact names exist. If not, use create_contact tool first or ask user.
                 2. For brokerage fees, assume standard 2% paid by packer unless specified otherwise.
                 3. If user wants to delete/remove the last deal, use delete_last_deal.
                 4. Be concise and professional.
                 `
             }]
          },
          tools: [{ functionDeclarations: [addDealTool, addContactTool, deleteLastDealTool] }],
        },
        callbacks: {
          onopen: async () => {
            setStatus('listening');
            
            // Audio Setup
            inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            outputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            
            // Input Stream
            streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
            const source = inputContextRef.current.createMediaStreamSource(streamRef.current);
            processorRef.current = inputContextRef.current.createScriptProcessor(4096, 1, 1);
            
            processorRef.current.onaudioprocess = (e) => {
               const inputData = e.inputBuffer.getChannelData(0);
               
               // Simple volume meter
               let sum = 0;
               for(let i=0; i<inputData.length; i++) sum += inputData[i] * inputData[i];
               const rms = Math.sqrt(sum / inputData.length);
               setVolume(Math.min(rms * 5, 1)); // Scale for visual

               const pcmBlob = createBlob(inputData);
               sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
            };

            source.connect(processorRef.current);
            processorRef.current.connect(inputContextRef.current.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            // Handle Audio Output
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
                setStatus('speaking');
                if (!outputContextRef.current) return;
                
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputContextRef.current.currentTime);
                const audioBuffer = await decodeAudioData(
                    base64ToUint8Array(audioData), 
                    outputContextRef.current,
                    24000
                );
                
                const source = outputContextRef.current.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputContextRef.current.destination);
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                
                audioQueueRef.current.push(source);
                source.onended = () => {
                    const idx = audioQueueRef.current.indexOf(source);
                    if (idx > -1) audioQueueRef.current.splice(idx, 1);
                    if (audioQueueRef.current.length === 0) setStatus('listening');
                };
            }

            // Handle Tool Calls
            if (msg.toolCall) {
                for (const fc of msg.toolCall.functionCalls) {
                    let result: Record<string, any> = { status: 'ok' };
                    
                    if (fc.name === 'add_deal') {
                        const args = fc.args as any;
                        // Resolve IDs from names
                        let packer = contacts.find(c => c.name.toLowerCase().includes(args.packerName.toLowerCase()));
                        let buyer = contacts.find(c => c.name.toLowerCase().includes(args.buyerName.toLowerCase()));
                        
                        // Fallback: Create contacts if they don't exist (Simplified logic for demo)
                        if (!packer) {
                            const newPacker: Contact = { id: generateId(), name: args.packerName, type: 'packer', country: '' };
                            onAddContact(newPacker);
                            packer = newPacker;
                        }
                        if (!buyer) {
                             const newBuyer: Contact = { id: generateId(), name: args.buyerName, type: 'buyer', country: '' };
                             onAddContact(newBuyer);
                             buyer = newBuyer;
                        }

                        const newDeal: Deal = {
                            id: generateId(),
                            createdAt: Date.now(),
                            date: new Date().toISOString().split('T')[0],
                            contractNo: args.contractNo || '',
                            packerId: packer.id,
                            buyerId: buyer.id,
                            product: { name: args.productName, variety: '', caliber: '' },
                            quantity: args.quantity,
                            quantityUnit: (args.quantityUnit as Unit) || 'kg',
                            containerCount: 1,
                            price: args.price,
                            priceUnit: (args.priceUnit as Unit) || 'kg',
                            brokerage: {
                                payer: 'packer', feeType: 'percent', feeValue: 2, extraFee: 0, isPaid: false
                            }
                        };
                        onAddDeal(newDeal);
                        result = { status: 'success', message: `Deal added for ${args.productName}` };
                    } else if (fc.name === 'create_contact') {
                         const args = fc.args as any;
                         onAddContact({
                             id: generateId(),
                             name: args.name,
                             type: args.type as any,
                             country: args.country || ''
                         });
                         result = { status: 'success', message: `Contact ${args.name} created` };
                    } else if (fc.name === 'delete_last_deal') {
                         if (deals.length > 0) {
                             onDeleteDeal(deals[0].id); // Deals are usually sorted newest first in UI state logic [new, ...old]
                             result = { status: 'success', message: 'Last deal deleted' };
                         } else {
                             result = { status: 'error', message: 'No deals to delete' };
                         }
                    }

                    // Send response back
                    sessionPromise.then(session => session.sendToolResponse({
                        functionResponses: [{
                            id: fc.id,
                            name: fc.name,
                            response: result
                        }]
                    }));
                }
            }
          },
          onclose: () => {
             stopSession();
          },
          onerror: (e) => {
             console.error(e);
             stopSession();
          }
        }
      });
      
      sessionRef.current = await sessionPromise;

    } catch (e) {
      console.error("Connection failed", e);
      stopSession();
    }
  };

  const toggleSession = () => {
    if (isActive) {
      stopSession();
    } else {
      startSession();
    }
  };

  if (!isOpen) {
    return (
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 w-14 h-14 bg-gradient-to-r from-brand-600 to-brand-500 rounded-full shadow-lg flex items-center justify-center text-white hover:scale-110 transition-transform z-50"
      >
        <Mic size={24} />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden flex flex-col animate-in slide-in-from-bottom-10 fade-in duration-300">
      {/* Header */}
      <div className="bg-slate-900 text-white p-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${status === 'idle' ? 'bg-slate-500' : 'bg-green-500 animate-pulse'}`}></div>
            <h3 className="font-bold text-sm">MS Asistanım AI</h3>
        </div>
        <button onClick={() => { stopSession(); setIsOpen(false); }} className="text-slate-400 hover:text-white">
            <X size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 flex flex-col items-center justify-center gap-4 bg-slate-50">
         {status === 'connecting' && (
             <div className="text-brand-600 flex flex-col items-center">
                 <Loader2 size={32} className="animate-spin mb-2" />
                 <span className="text-xs font-medium">Bağlanıyor...</span>
             </div>
         )}
         
         {status !== 'connecting' && (
             <div className="relative">
                 {/* Visualizer ring */}
                 <div 
                    className={`absolute inset-0 rounded-full border-4 border-brand-200 transition-all duration-100`}
                    style={{ transform: `scale(${1 + volume})`, opacity: isActive ? 0.5 : 0 }}
                 ></div>
                 
                 <button 
                    onClick={toggleSession}
                    className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-colors shadow-inner ${
                        isActive ? 'bg-red-50 text-red-600 border-2 border-red-100' : 'bg-brand-50 text-brand-600 border-2 border-brand-100'
                    }`}
                 >
                    {isActive ? <MicOff size={32} /> : <Mic size={32} />}
                 </button>
             </div>
         )}

         <div className="text-center">
             <p className="font-semibold text-slate-800">
                {isActive ? (status === 'speaking' ? 'Konuşuyor...' : 'Dinliyor...') : 'Konuşmak için dokun'}
             </p>
             <p className="text-xs text-slate-500 mt-1 px-4">
                {isActive 
                  ? "Sisteme kontrat ekleyebilir, silebilir veya durum sorabilirsiniz." 
                  : "Mikrofona tıklayarak sesli asistanı başlatın."}
             </p>
         </div>
      </div>
      
      {/* Footer Instructions */}
      <div className="bg-white p-3 text-xs text-slate-400 text-center border-t border-slate-100">
          Powered by Gemini Live
      </div>
    </div>
  );
};