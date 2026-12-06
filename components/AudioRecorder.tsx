import React, { useState, useRef } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { transcribeAudio } from '../services/geminiService';

interface AudioRecorderProps {
  onTranscription: (text: string) => void;
  onError?: (message: string) => void;
}

const AudioRecorder: React.FC<AudioRecorderProps> = ({ onTranscription, onError }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await processAudio(blob);
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      if (onError) {
        onError('Microphone permission is required for voice dictation.');
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const processAudio = async (blob: Blob) => {
    setIsProcessing(true);
    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Failed to read audio recording'));
        reader.readAsDataURL(blob);
      });

      const text = await transcribeAudio(base64Content, blob.type);
      if (text) onTranscription(text);
    } catch (err) {
      console.error('Transcription failed', err);
      if (onError) {
        onError('Voice transcription failed. Please try again.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex items-center">
      {!isRecording && !isProcessing && (
        <button
          type="button"
          onClick={startRecording}
          className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200 hover:border-blue-200 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          title="Dictate workflow with voice"
          aria-label="Start voice recording"
        >
          <Mic size={15} />
        </button>
      )}
      {isRecording && (
        <button
          type="button"
          onClick={stopRecording}
          className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm"
          title="Stop recording"
          aria-label="Stop voice recording"
        >
          <Square size={12} className="fill-current" />
          <span>Stop</span>
        </button>
      )}
      {isProcessing && (
        <div
          className="h-8 w-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center"
          title="Transcribing audio..."
        >
          <Loader2 size={15} className="animate-spin" />
        </div>
      )}
    </div>
  );
};

export default AudioRecorder;